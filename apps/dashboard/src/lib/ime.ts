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

/**
 * Whether this key press only confirms what an input method (Japanese, Chinese, Korean) composes.
 * Safari ends the composition before the key arrives and leaves only the key code 229 to tell.
 */
export function isComposing(event: { nativeEvent: { isComposing?: boolean; keyCode?: number } }) {
  return event.nativeEvent.isComposing === true || event.nativeEvent.keyCode === 229
}
