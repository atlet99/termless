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

export function parseFolders(output: string, limit = 300): string[] {
  return output
    .split('\n')
    .filter((path) => path !== '' && path.split('/').every((part) => /^[\w-][\w.-]*$/.test(part)))
    .toSorted((a, b) => a.localeCompare(b))
    .slice(0, limit)
}
