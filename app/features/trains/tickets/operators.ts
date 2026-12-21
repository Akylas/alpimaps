export type OperatorId = 'tgv-inoui' | 'ouigo' | 'ter' | 'intercites' | 'transilien' | 'sncf' | 'other';
export type OperatorFamily = 'sncf' | 'other';
/** where the live times of the operator come from: the SNCF GTFS-RT patch on top of Transitous, or Transitous alone */
export type RealtimeSource = 'sncf-gtfs-rt' | 'transitous';

export interface Operator {
    id: OperatorId;
    family: OperatorFamily;
    realtime: RealtimeSource;
}

export interface OperatorHints {
    organizationName?: string;
    passTypeIdentifier?: string;
    description?: string;
    /** the label of the train number field: `TER`, `TGV INOUI`... */
    product?: string;
    trainNumber?: string;
}

const SNCF_FAMILY = /sncf|voyages-sncf|ouigo|oui\.sncf/i;
// first match wins: `TGV INOUI` before `TGV`
const SNCF_PRODUCTS: [RegExp, OperatorId][] = [
    [/ouigo/i, 'ouigo'],
    [/inoui|\btgv\b/i, 'tgv-inoui'],
    [/intercit/i, 'intercites'],
    [/transilien|\brer\b/i, 'transilien'],
    [/\bter\b/i, 'ter']
];
// a TER number has five digits, the TGV and Intercités ones four
const TER_NUMBER = /^\d{5}$/;

/**
 * The operator of a pass, which says where its live times are looked up. Only the SNCF family has a patch of its own:
 * every other operator is left to Transitous. A new operator is a line in the tables above and a `RealtimeSource`.
 */
export function detectOperator({ description, organizationName, passTypeIdentifier, product, trainNumber }: OperatorHints): Operator {
    const known = product ? SNCF_PRODUCTS.find(([pattern]) => pattern.test(product)) : undefined;
    const isSncf = !!known || [organizationName, passTypeIdentifier, description].some((text) => !!text && SNCF_FAMILY.test(text));
    if (!isSncf) {
        return { id: 'other', family: 'other', realtime: 'transitous' };
    }
    const id: OperatorId = known ? known[1] : trainNumber && TER_NUMBER.test(trainNumber) ? 'ter' : 'sncf';
    return { id, family: 'sncf', realtime: 'sncf-gtfs-rt' };
}

/** The source of the delays for a stored operator id: what a follow of a ticket's train is told. */
export function realtimeSourceOf(id: OperatorId): RealtimeSource {
    return id === 'other' ? 'transitous' : 'sncf-gtfs-rt';
}
