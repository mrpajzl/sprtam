import type { IncomingMessage } from 'node:http'
import { BlockList, isIPv4, isIPv6 } from 'node:net'

// The client's address behind Cloudflare and the proxy (Traefik), for rate limits only. Shared by the server of
// sprtam.cz and the content service (moderator/server/http.ts).

// Cloudflare's address ranges (https://www.cloudflare.com/ips/). Only a request that reached our proxy from one
// of them carries a CF-Connecting-IP we can believe; anyone connecting to the origin directly could forge it.
const CLOUDFLARE = new BlockList()
for (const r of [
  '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20',
  '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
  '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32',
]) { const [a, n] = r.split('/'); CLOUDFLARE.addSubnet(a, Number(n), a.includes(':') ? 'ipv6' : 'ipv4') }

export const isCloudflare = (ip: string) => (isIPv4(ip) ? CLOUDFLARE.check(ip, 'ipv4') : isIPv6(ip) ? CLOUDFLARE.check(ip, 'ipv6') : false)

/**
 * The client's address. Behind the proxy (`trustProxy`) the peer that reached the proxy is the last
 * X-Forwarded-For entry; CF-Connecting-IP counts only when that peer is Cloudflare.
 */
export function clientIp(req: IncomingMessage, trustProxy: boolean): string {
  const socket = (req.socket.remoteAddress ?? '?').replace(/^::ffff:/, '')
  if (!trustProxy) return socket
  const xff = String(req.headers['x-forwarded-for'] ?? '').split(',').map((x) => x.trim()).filter(Boolean)
  const peer = (xff[xff.length - 1] ?? socket).replace(/^::ffff:/, '')
  const cf = req.headers['cf-connecting-ip']
  return isCloudflare(peer) && typeof cf === 'string' && (isIPv4(cf) || isIPv6(cf)) ? cf : peer
}

/** Rate-limit key of an address: IPv6 by its /64 (one household or server gets a whole /64). */
export const ipKey = (ip: string) => (isIPv6(ip) ? ip.split(':').slice(0, 4).join(':') : ip)
