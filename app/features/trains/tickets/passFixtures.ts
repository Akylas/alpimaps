// Anonymised passes in the structure SNCF Connect writes: one pass per train and per traveller, the station and the
// train number in labelled fields, no `semantics`, an Aztec code (a byte string in ISO-8859-1). Names, references and codes are made up.

export interface SncfPassOptions {
    serial?: string;
    passenger?: string;
    from?: string;
    to?: string;
    departure?: string;
    arrival?: string;
    /** the label of the train number field: the product */
    product?: string;
    number?: string;
    coach?: string;
    seat?: string;
    reference?: string;
    code?: string;
    organizationName?: string;
    voided?: boolean;
}

export function sncfPass(options: SncfPassOptions = {}): string {
    const {
        arrival = '2026-12-25T19:39:00+01:00',
        coach,
        code = '\u0001FAKE\u0000CODEé',
        departure = '2026-12-25T18:16:00+01:00',
        from = 'LYON PART DIEU',
        number = 'n° 17633',
        organizationName = 'SNCF Connect',
        passenger = 'ALICE MARTIN',
        product = 'TER',
        reference = 'ABC123',
        seat,
        serial = '000000001.0.0',
        to = 'GRENOBLE',
        voided = false
    } = options;
    return JSON.stringify({
        formatVersion: 1,
        serialNumber: serial,
        passTypeIdentifier: 'pass.com.voyages-sncf.app',
        description: 'SNCF Connect • Pass',
        teamIdentifier: 'TEAM000000',
        organizationName,
        beacons: [],
        locations: [],
        relevantDates: [{ date: new Date(Date.parse(departure) - 3600000).toISOString().replace('.000Z', 'Z') }],
        barcodes: [{ format: 'PKBarcodeFormatAztec', altText: `Dossier ${reference}`, message: code, messageEncoding: 'ISO-8859-1' }],
        boardingPass: {
            headerFields: [{ key: 'departure_date_header', label: 'trip_label', value: departure, dateStyle: 'PKDateStyleShort', timeStyle: 'PKDateStyleShort', ignoresTimeZone: true }],
            primaryFields: [
                { key: 'origin', label: 'origin_label', value: from, textAlignment: 'PKTextAlignmentLeft' },
                { key: 'destination', label: 'destination_label', value: to, textAlignment: 'PKTextAlignmentRight' }
            ],
            secondaryFields: [
                { key: 'passenger', label: 'name_label', value: passenger },
                ...(coach ? [{ key: 'coach', label: 'coach_label', value: coach }] : []),
                ...(seat ? [{ key: 'seat', label: 'place_label', value: seat }] : [])
            ],
            auxiliaryFields: [
                { key: 'departure_time', label: 'departure_label', value: departure, timeStyle: 'PKDateStyleShort', ignoresTimeZone: true },
                { key: 'train_number', label: product, value: number },
                { key: 'arrival_time', label: 'arrival_label', value: arrival, timeStyle: 'PKDateStyleShort', ignoresTimeZone: true }
            ],
            backFields: [
                { key: 'pnr', label: 'reference_label', value: reference },
                { key: 'ticket_info', label: 'mbillet_label', value: 'mbillet_description' }
            ],
            transitType: 'PKTransitTypeTrain'
        },
        relevantDate: new Date(Date.parse(departure) - 3600000).toISOString().replace('.000Z', 'Z'),
        expirationDate: new Date(Date.parse(departure) + 82800000).toISOString().replace('.000Z', 'Z'),
        voided,
        sharingProhibited: false
    });
}

/** a boarding pass that is not a ground ticket, an event ticket and a coupon: the kinds to leave alone */
export function flightPass() {
    return JSON.stringify({
        formatVersion: 1,
        serialNumber: 'FLIGHT-1',
        passTypeIdentifier: 'pass.example.airline',
        organizationName: 'Example Airways',
        description: 'Boarding pass',
        barcodes: [{ format: 'PKBarcodeFormatPDF417', message: 'M1DOE/JANE', messageEncoding: 'iso-8859-1' }],
        boardingPass: {
            transitType: 'PKTransitTypeAir',
            primaryFields: [
                { key: 'origin', label: 'LYS', value: 'Lyon' },
                { key: 'destination', label: 'CDG', value: 'Paris' }
            ],
            auxiliaryFields: [{ key: 'flight', label: 'Flight', value: 'XA 123' }]
        }
    });
}

export function eventTicketPass() {
    return JSON.stringify({
        formatVersion: 1,
        serialNumber: 'EVENT-1',
        passTypeIdentifier: 'pass.example.events',
        organizationName: 'Example Concerts',
        description: 'Concert',
        barcodes: [{ format: 'PKBarcodeFormatQR', message: 'EVENT-QR', messageEncoding: 'iso-8859-1' }],
        eventTicket: { primaryFields: [{ key: 'event', label: 'EVENT', value: 'Concert' }] }
    });
}

export function couponPass() {
    return JSON.stringify({
        formatVersion: 1,
        serialNumber: 'COUPON-1',
        passTypeIdentifier: 'pass.example.shop',
        organizationName: 'Example Shop',
        description: 'Coupon',
        coupon: { primaryFields: [{ key: 'offer', label: 'OFFER', value: '10%' }] }
    });
}

/** a pass of another operator that writes `semantics`, the way Apple documents it */
export function semanticTrainPass() {
    return JSON.stringify({
        formatVersion: 1,
        serialNumber: 'DB-1',
        passTypeIdentifier: 'pass.example.rail',
        organizationName: 'Example Rail',
        description: 'Ticket',
        barcodes: [{ format: 'PKBarcodeFormatQR', message: 'RAIL-QR-1', messageEncoding: 'iso-8859-1' }],
        semantics: {
            departureStationName: 'Berlin Hbf',
            destinationStationName: 'Hamburg Hbf',
            originalDepartureDate: '2026-12-25T08:00:00+01:00',
            currentDepartureDate: '2026-12-25T08:05:00+01:00',
            currentArrivalDate: '2026-12-25T10:00:00+01:00',
            vehicleNumber: '1601',
            vehicleName: 'ICE',
            confirmationNumber: 'XYZ789',
            passengerName: { givenName: 'Bob', familyName: 'Durand' },
            seats: [{ seatSection: '12', seatNumber: '34', seatType: '2' }]
        },
        boardingPass: { transitType: 'PKTransitTypeTrain', primaryFields: [], auxiliaryFields: [] }
    });
}
