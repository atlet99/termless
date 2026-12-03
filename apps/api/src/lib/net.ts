/**
 * Copyright 2026 Abdurakhman Rakhmankulov
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 * http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { lookup as dnsLookup } from 'node:dns'
import http from 'node:http'
import https from 'node:https'
import { BlockList, isIP } from 'node:net'
import type { LookupFunction } from 'node:net'

/* eslint-disable sonarjs/no-hardcoded-ip -- the reserved ranges are the point of this list */
const NON_PUBLIC = [
  '0.0.0.0/8',
  '10.0.0.0/8',
  '100.64.0.0/10',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '172.16.0.0/12',
  '192.168.0.0/16',
  '198.18.0.0/15',
  '224.0.0.0/4',
  '240.0.0.0/4',
  '::/128',
  '::1/128',
  '64:ff9b::/96',
  'fc00::/7',
  'fe80::/10',
  'ff00::/8',
]

function family(ip: string): 'ipv4' | 'ipv6' {
  return isIP(ip) === 6 ? 'ipv6' : 'ipv4'
}

/** Builds a matcher from addresses and CIDR ranges; throws on a malformed entry. */
export function ipMatcher(entries: string[]): (ip: string) => boolean {
  const list = new BlockList()
  for (const entry of entries) {
    const [address = '', prefix] = entry.split('/')
    if (prefix === undefined) list.addAddress(address, family(address))
    else list.addSubnet(address, Number(prefix), family(address))
  }
  return (ip) => isIP(ip) !== 0 && list.check(ip, family(ip))
}

export const isNonPublicIP = ipMatcher(NON_PUBLIC)

const publicOnlyLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    const first = addresses?.[0]
    if (error || !first || addresses.some((a) => isNonPublicIP(a.address))) {
      callback(error ?? new Error(`Blocked address for ${hostname}`), '', 4)
      return
    }
    if (options.all) callback(null, addresses)
    else callback(null, first.address, first.family)
  })
}

export function isForbiddenUrl(urlString: string): boolean {
  if (!URL.canParse(urlString)) return true
  const url = new URL(urlString)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return true
  const host = url.hostname.replaceAll(/^\[|]$/g, '')
  if (host === 'localhost' || host.endsWith('.localhost')) return true
  return isIP(host) !== 0 && isNonPublicIP(host)
}

/** POST that checks the address actually connected to (no DNS rebinding) and never redirects. */
export function postToPublicUrl(
  urlString: string,
  headers: Record<string, string>,
  body: string,
): Promise<number> {
  if (isForbiddenUrl(urlString)) return Promise.reject(new Error('Forbidden URL'))
  const url = new URL(urlString)
  const client = url.protocol === 'https:' ? https : http
  return new Promise((resolve, reject) => {
    const request = client.request(
      url,
      { method: 'POST', headers, lookup: publicOnlyLookup, signal: AbortSignal.timeout(5000) },
      (response) => {
        response.resume()
        resolve(response.statusCode ?? 0)
      },
    )
    request.on('error', reject)
    request.end(body)
  })
}
