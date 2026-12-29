// An omitted optional value is null. NaN always means a correction is needed.
export function parseNumber(input, { min, max, decimal = false, optional = false }) {
    const text = input.replace(/[０-９．]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
        .replace(/\s/g, "");
    if (optional && text === "") return null;
    if (!(decimal ? /^\d+(?:\.\d)?$/ : /^\d+$/).test(text)) return NaN;
    const value = Number(text);
    return min <= value && value <= max ? value : NaN;
}

export function estimate({ nights, clothing, interval, extraL, souvenirsL }, coefficients) {
    const { fixedL, clothingL, roundUpL } = coefficients;
    const outfits = interval ? Math.min(nights, interval) : nights;
    const perNightL = clothingL[clothing];
    const outboundRaw = fixedL + perNightL * outfits + extraL;
    const returnRaw = outboundRaw + souvenirsL;
    const outboundL = Math.ceil(outboundRaw / roundUpL) * roundUpL;
    const returnL = Math.ceil(returnRaw / roundUpL) * roundUpL;
    return { outfits, perNightL, outboundRaw, returnRaw, outboundL, returnL, targetL: Math.max(outboundL, returnL) };
}

export function compareOwn({ outboundL, returnL }, capacityL) {
    if (capacityL == null) return null;
    const missing = liters => Math.max(0, liters * 10 - capacityL * 10) / 10;
    const outbound = missing(outboundL);
    const inbound = missing(returnL);
    return { outbound, inbound, status: outbound ? "both_short" : inbound ? "return_short" : "fits" };
}

export function laundryOption(trip, coefficients, current) {
    if (current.outfits < 3) return null;
    const next = estimate({ ...trip, interval: 2 }, coefficients);
    const savedL = current.returnL - next.returnL;
    return savedL > 0 ? { ...next, savedL } : null;
}
