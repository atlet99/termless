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

/** The terminal shown beside the active one: never itself, never one that is gone. */
export function besideId(
  chosen: string | null,
  active: string | null,
  open: string[],
): string | null {
  return chosen !== null && chosen !== active && open.includes(chosen) ? chosen : null
}

/** What "split" puts beside the active terminal: its right neighbour, else the one before. */
export function neighbourId(active: string, open: string[]): string | null {
  const index = open.indexOf(active)
  return open[index + 1] ?? open[index - 1] ?? null
}
