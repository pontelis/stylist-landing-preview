// This list is written by scripts/canvas/webp.py: these frames have a phone copy, public/canvas/m, 800 px wide.
const MID = new Set('0011 0020 0027 0028 0033 0034 0040 0041 0046 0047 0059 0060 0062 0063 0068 0071 0078 0080 0083 0087 0091r 0093l 0095 0096 0119 0120 0123 0125 0137 0142 0159 0167 0170 0179 0181 0184 0191 0201 0202 0210 0211 0218 0219 0226 0227 0236 0240 h0003a h0003b h45 p0001a p0001b p0002a p0002b v0225a v0225b'.split(' '))
/** photo file for a rail sheet: small means a small screen, a smaller copy is enough for it */
export const photo = (id: string, small: boolean) => `/canvas/${small && MID.has(id) ? 'm' : 'img'}/${id}.webp`
