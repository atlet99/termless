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

/** A duration since `from`, in the two largest units that mean something. */
export function elapsed(from: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.floor((now - new Date(from).getTime()) / 60_000))
  const hours = Math.floor(minutes / 60)
  if (hours >= 24) return `${String(Math.floor(hours / 24))}d ${String(hours % 24)}h`
  if (hours > 0) return `${String(hours)}h ${String(minutes % 60)}m`
  return `${String(minutes)}m`
}
