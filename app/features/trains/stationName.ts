export function normalizeName(name: string) {
    return name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

/** "Lyon Part-Dieu" and "LYON PART DIEU" are one station, and so are "Lyon" and "Lyon Part-Dieu" */
export function sameStation(first: string, second: string) {
    const [firstName, secondName] = [normalizeName(first), normalizeName(second)];
    return !!firstName && !!secondName && (firstName === secondName || firstName.includes(secondName) || secondName.includes(firstName));
}
