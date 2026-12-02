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

/* eslint-disable sonarjs/no-hardcoded-ip, sonarjs/no-clear-text-protocols -- fixtures */
import { describe, expect, it, vi } from 'vitest'

import { ipMatcher, isForbiddenUrl, isNonPublicIP, postToPublicUrl } from '../src/lib/net.js'

vi.mock('node:dns', () => ({
  lookup: (_host: string, _options: unknown, callback: (...arguments_: unknown[]) => void) => {
    callback(null, [{ address: '169.254.169.254', family: 4 }])
  },
}))

describe('address checks', () => {
  it.each([
    '127.0.0.1',
    '::1',
    '10.0.0.5',
    '::ffff:192.168.1.1',
    'fd00::1',
    '100.64.0.1',
  ])('treats %s as non-public', (ip) => {
    expect(isNonPublicIP(ip)).toBe(true)
  })

  it('accepts public addresses and hostnames that merely look like IPv6 prefixes', () => {
    expect(isNonPublicIP('93.184.216.34')).toBe(false)
    expect(isForbiddenUrl('https://fd-example.com/hook')).toBe(false)
  })

  it.each([
    'http://[::1]/',
    'http://2130706433/',
    'ftp://example.com/',
    'http://localhost/',
    'x',
  ])('forbids %s', (url) => {
    expect(isForbiddenUrl(url)).toBe(true)
  })

  it('blocks a public-looking name that resolves to a private address', async () => {
    await expect(postToPublicUrl('http://rebind.example.com/', {}, '{}')).rejects.toThrow('Blocked')
  })

  it('matches CIDR allowlists', () => {
    const allowed = ipMatcher(['10.0.0.0/8', '127.0.0.1'])
    expect([allowed('10.2.3.4'), allowed('127.0.0.1'), allowed('8.8.8.8')]).toEqual([
      true,
      true,
      false,
    ])
  })
})
