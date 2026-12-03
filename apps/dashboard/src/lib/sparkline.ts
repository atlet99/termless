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

/** SVG points of a series in a 100 × `height` box, scaled to its own range. */
export function sparklinePoints(data: number[], height: number): string {
  if (data.length < 2) return ''
  const low = Math.min(...data)
  const range = Math.max(...data) - low
  return data
    .map((value, i) => {
      const x = (i / (data.length - 1)) * 100
      // A flat series runs through the middle
      const share = range === 0 ? 0.5 : (value - low) / range
      return `${x.toFixed(1)},${(height - 2 - share * (height - 4)).toFixed(1)}`
    })
    .join(' ')
}
