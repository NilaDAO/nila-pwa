import { planOnChain, shareKey, tokenKey } from '../chainAgreements';

// The node's plan/mint.py pack(): land << 224 | crop << 204 | sos << 172 | area << 148 | fields << 20.
const pack = (land, crop, sos, area, fields) =>
  (BigInt(land) << 224n) | (BigInt(crop) << 204n) | (BigInt(sos) << 172n) | (BigInt(area) << 148n) | (BigInt(fields) << 20n);

describe('crop agreements on chain (9 Dec: no agreements = no plan)', () => {
  const sos = Date.UTC(2027, 3, 15) / 1000;
  const id = pack(81, 12000, sos, 4047, 0b101).toString();
  const share = { from_date: '2027-04-15', area_m2: 4047 };

  it('matches a share to its token by sowing day and area', () => {
    expect(tokenKey(id)).toBe(shareKey(share));
  });

  it('a plan counts only with a share on chain; unknown while unread', () => {
    const agreements = { ids: [id], keys: new Set([tokenKey(id)]) };
    expect(planOnChain({ plan: { shares: [share] } }, agreements)).toBe(true);
    expect(planOnChain({ plan: { shares: [{ ...share, area_m2: 4000 }] } }, agreements)).toBe(false);
    expect(planOnChain({ plan: { shares: [] } }, agreements)).toBe(false);
    expect(planOnChain({ plan: { shares: [share] } }, undefined)).toBe(undefined);
    expect(planOnChain(null, agreements)).toBe(false);
  });
});
