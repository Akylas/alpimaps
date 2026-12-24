import { type Operator, detectOperator } from '~/features/trains/tickets/operators';

export type CodeFormat = 'qr' | 'aztec' | 'pdf417' | 'code128';

export interface TicketCode {
    format: CodeFormat;
    /** the bytes of the code, one per character when the encoding is ISO-8859-1 */
    message: string;
    encoding: string;
    altText?: string;
}

export interface ParsedPass {
    serial: string;
    organization: string;
    mode: 'train' | 'bus';
    operator: Operator;
    /** the kind of train as the pass writes it: `TER`, `TGV INOUI` */
    product?: string;
    trainNumber?: string;
    from: string;
    to: string;
    departureMillis: number;
    arrivalMillis?: number;
    passenger?: string;
    coach?: string;
    seat?: string;
    travelClass?: string;
    reference?: string;
    code?: TicketCode;
    expiresMillis?: number;
}

export type IgnoreReason = 'invalid' | 'voided' | 'not_boarding_pass' | 'not_ground_transit' | 'incomplete';

export type PassOutcome = { kind: 'accepted'; pass: ParsedPass } | { kind: 'ignored'; reason: IgnoreReason; label?: string };

interface Field {
    key: string;
    label?: string;
    value: unknown;
}

interface RawPass {
    serialNumber?: string;
    passTypeIdentifier?: string;
    organizationName?: string;
    description?: string;
    voided?: boolean;
    relevantDate?: string;
    relevantDates?: { date?: string; startDate?: string }[];
    expirationDate?: string;
    barcode?: RawBarcode;
    barcodes?: RawBarcode[];
    semantics?: Semantics;
    boardingPass?: Record<string, unknown> & { transitType?: string };
}

interface RawBarcode {
    format?: string;
    message?: string;
    messageEncoding?: string;
    altText?: string;
}

interface Semantics {
    departureStationName?: string;
    destinationStationName?: string;
    originalDepartureDate?: string;
    currentDepartureDate?: string;
    originalArrivalDate?: string;
    currentArrivalDate?: string;
    vehicleNumber?: string;
    vehicleName?: string;
    confirmationNumber?: string;
    passengerName?: { givenName?: string; familyName?: string };
    seats?: { seatSection?: string; seatNumber?: string; seatType?: string; seatDescription?: string }[];
}

const FIELD_SECTIONS = ['headerFields', 'primaryFields', 'secondaryFields', 'auxiliaryFields', 'backFields'];
const BARCODE_FORMATS: Record<string, CodeFormat> = {
    PKBarcodeFormatQR: 'qr',
    PKBarcodeFormatAztec: 'aztec',
    PKBarcodeFormatPDF417: 'pdf417',
    PKBarcodeFormatCode128: 'code128'
};
const GROUND_TRANSIT: Record<string, 'train' | 'bus'> = { PKTransitTypeTrain: 'train', PKTransitTypeBus: 'bus' };
// a label that is a key of the pass' own strings file (`origin_label`), not a word to show
const STRING_KEY = /_label$/i;
const KNOWN_PRODUCT = /(TGV INOUI|INOUI|OUIGO|INTERCIT[ÉE]S|TRANSILIEN|TER|TGV)/i;
const SMALL_WORDS = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'sur', 'sous', 'en', 'et', 'aux', 'au']);

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '');
const timeOf = (value: unknown) => {
    const millis = Date.parse(text(value));
    return isNaN(millis) ? undefined : millis;
};

/** the stations of SNCF are in capitals: `LYON PART DIEU` is `Lyon Part Dieu`, `SAINT-PIERRE DES CORPS` is `Saint-Pierre des Corps` */
function titleCase(name: string, keepSmallWords: boolean) {
    if (name !== name.toUpperCase()) {
        return name;
    }
    return name
        .toLowerCase()
        .replace(/(^|[\s-])([^\s'’-])([^\s'’-]*)/g, (match, separator: string, first: string, rest: string, offset: number) =>
            keepSmallWords && offset > 0 && SMALL_WORDS.has(first + rest) && separator === ' ' ? match : separator + first.toUpperCase() + rest
        );
}

function fieldsOf(pass: RawPass): Field[] {
    return FIELD_SECTIONS.flatMap((section) => {
        const fields = pass.boardingPass?.[section];
        return Array.isArray(fields) ? (fields as Field[]) : [];
    });
}

function findField(fields: Field[], keys: RegExp) {
    return fields.find((field) => keys.test(field.key ?? '') && text(field.value));
}

function codeOf(pass: RawPass): TicketCode | undefined {
    const barcode =
        pass.barcodes?.find((candidate) => candidate.message && BARCODE_FORMATS[candidate.format]) ?? (pass.barcode?.message && BARCODE_FORMATS[pass.barcode.format] ? pass.barcode : undefined);
    if (!barcode) {
        return undefined;
    }
    return {
        format: BARCODE_FORMATS[barcode.format],
        message: barcode.message,
        encoding: (barcode.messageEncoding || 'iso-8859-1').toLowerCase(),
        ...(barcode.altText ? { altText: barcode.altText } : {})
    };
}

function productAndNumber(fields: Field[], semantics: Semantics | undefined) {
    const field = findField(fields, /train.?(number|no)|^number$|vehicle/i);
    const digits = (value: string) => /(?:n°|no\.?|#)?\s*([A-Za-z]{0,2}\d+)/.exec(value)?.[1];
    if (field) {
        const label = text(field.label);
        const product = label && !STRING_KEY.test(label) ? label : undefined;
        return { product, trainNumber: digits(text(field.value)) };
    }
    if (semantics?.vehicleNumber) {
        return { product: text(semantics.vehicleName) || undefined, trainNumber: digits(text(semantics.vehicleNumber)) };
    }
    // no field of its own: a product name followed by a number somewhere in the texts
    for (const candidate of fields) {
        const match = new RegExp(`${KNOWN_PRODUCT.source}\\s*(?:n°)?\\s*(\\d+)`, 'i').exec(`${text(candidate.label)} ${text(candidate.value)}`);
        if (match) {
            return { product: match[1].toUpperCase(), trainNumber: match[2] };
        }
    }
    return {};
}

/**
 * What a train or bus ticket says. A pass is taken for one when it is a boarding pass of a ground transit type that gives
 * where and when. Anything else (a flight, a boat, an event ticket, a coupon, a store card) is `ignored` with the reason.
 */
export function parsePass(json: string): PassOutcome {
    let pass: RawPass;
    try {
        pass = JSON.parse(json);
    } catch {
        return { kind: 'ignored', reason: 'invalid' };
    }
    if (!pass || typeof pass !== 'object' || Array.isArray(pass)) {
        return { kind: 'ignored', reason: 'invalid' };
    }
    const label = pass.organizationName || pass.description;
    if (pass.voided) {
        return { kind: 'ignored', reason: 'voided', label };
    }
    if (!pass.boardingPass || typeof pass.boardingPass !== 'object') {
        return { kind: 'ignored', reason: 'not_boarding_pass', label };
    }
    const mode = GROUND_TRANSIT[pass.boardingPass.transitType];
    if (!mode) {
        return { kind: 'ignored', reason: 'not_ground_transit', label };
    }

    const fields = fieldsOf(pass);
    const { semantics } = pass;
    const fromName = text(findField(fields, /^(origin|from|departure_?station)$/i)?.value) || text(semantics?.departureStationName);
    const toName = text(findField(fields, /^(destination|to|arrival_?station)$/i)?.value) || text(semantics?.destinationStationName);
    const departureMillis =
        timeOf(findField(fields, /^departure_?(time|date)?$/i)?.value) ??
        timeOf(semantics?.currentDepartureDate) ??
        timeOf(semantics?.originalDepartureDate) ??
        timeOf(findField(fields, /^departure_date_header$/i)?.value) ??
        timeOf(pass.relevantDate) ??
        timeOf(pass.relevantDates?.[0]?.date ?? pass.relevantDates?.[0]?.startDate);
    if (!fromName || !toName || departureMillis === undefined) {
        return { kind: 'ignored', reason: 'incomplete', label };
    }

    const { product, trainNumber } = productAndNumber(fields, semantics);
    const semanticSeat = semantics?.seats?.[0];
    const coach = text(findField(fields, /^(coach|car|voiture|wagon)$/i)?.value) || text(semanticSeat?.seatSection);
    const seatNumber = text(findField(fields, /^(seat|place|siege)$/i)?.value) || text(semanticSeat?.seatNumber);
    const travelClass = text(findField(fields, /^(class|classe|travel_?class)$/i)?.value) || text(semanticSeat?.seatType);
    const code = codeOf(pass);
    const expiresMillis = timeOf(pass.expirationDate);
    const semanticPassenger = semantics?.passengerName ? [semantics.passengerName.givenName, semantics.passengerName.familyName].filter(Boolean).join(' ') : '';
    const reference = text(findField(fields, /^(pnr|reference|booking|confirmation)/i)?.value) || text(semantics?.confirmationNumber) || /^\S+\s+(\S+)$/.exec(pass.barcodes?.[0]?.altText ?? '')?.[1];
    const passenger = text(findField(fields, /^(passenger|traveller|traveler|pax)$/i)?.value) || semanticPassenger;
    return {
        kind: 'accepted',
        pass: {
            serial: text(pass.serialNumber),
            organization: text(pass.organizationName),
            mode,
            operator: detectOperator({ organizationName: pass.organizationName, passTypeIdentifier: pass.passTypeIdentifier, description: pass.description, product, trainNumber }),
            ...(product ? { product } : {}),
            ...(trainNumber ? { trainNumber } : {}),
            from: titleCase(fromName, true),
            to: titleCase(toName, true),
            departureMillis,
            arrivalMillis: timeOf(findField(fields, /^arrival_?(time|date)?$/i)?.value) ?? timeOf(semantics?.currentArrivalDate) ?? timeOf(semantics?.originalArrivalDate),
            ...(passenger ? { passenger: titleCase(passenger, false) } : {}),
            ...(coach ? { coach } : {}),
            ...(seatNumber ? { seat: seatNumber } : {}),
            ...(travelClass ? { travelClass } : {}),
            ...(reference ? { reference } : {}),
            ...(code ? { code } : {}),
            ...(expiresMillis !== undefined ? { expiresMillis } : {})
        }
    };
}
