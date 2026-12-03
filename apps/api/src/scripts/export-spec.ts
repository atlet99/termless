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

/* The spec comes from the same application that serves requests; nothing is connected */
process.env.ENCRYPTION_KEY ??= '0'.repeat(64)
delete process.env.REDIS_URL

const { buildApp } = await import('../app.js')

// eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- never queried
const fastify = await buildApp({} as Parameters<typeof buildApp>[0])
await fastify.ready()
process.stdout.write(JSON.stringify(fastify.swagger(), null, 2))
await fastify.close()
