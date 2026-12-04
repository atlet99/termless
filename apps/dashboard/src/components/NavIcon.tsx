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

const PATHS: Record<string, string> = {
  split: 'M2.500 3h11v10h-11zM8 3v10',
  menu: 'M2.500 4.500h11M2.500 8h11M2.500 11.500h11',
  up: 'M4 10l4-4 4 4',
  down: 'M4 6l4 4 4-4',
  close: 'M4 4l8 8M12 4l-8 8',
  terminal: 'M2.5 3.5h11v9h-11zM4.5 6l2 2-2 2M8 10h3',
  sessions: 'M2.5 2.5h4.5v4.5H2.5zM9 2.5h4.5v4.5H9zM2.5 9h4.5v4.5H2.5zM9 9h4.5v4.5H9z',
  tasks: 'M2.5 4l1.2 1.2L6 3M2.5 11l1.2 1.2L6 10M8.5 4.5h5M8.5 11.5h5',
  workspaces: 'M2 4.5h4l1.5 1.5H14v6.5H2z',
  recordings: 'M8 2.5a5.5 5.5 0 110 11 5.5 5.5 0 010-11zM8 6a2 2 0 110 4 2 2 0 010-4z',
  templates: 'M5.5 5.5h8v8h-8zM10.5 5.5v-3h-8v8h3',
  snippets: 'M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5',
  vars: 'M6 2.5c-2 0-1 4-3 5.5 2 1.500 1 5.500 3 5.5M10 2.500c2 0 1 4 3 5.500-2 1.500-1 5.500-3 5.500',
  webhooks:
    'M6.5 9.5l3-3M7 4.5l1.5-1.500a2.800 2.800 0 014 4L11 8.500M9 11.500L7.500 13a2.800 2.800 0 01-4-4L5 7.500',
  logs: 'M3 4h10M3 8h10M3 12h6',
  admin:
    'M6 7.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM1.500 13.500a4.500 4.500 0 019 0M10.500 2.800a2.500 2.500 0 010 4.400M12 9.500a4.500 4.500 0 012.500 4',
  settings: 'M2.500 4.500h5M11 4.500h2.500M2.500 11.500H5M8.500 11.500h5M9.200 3v3M6.700 10v3',
}

export function NavIcon({ icon, size = 20 }: { icon: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[icon] ?? PATHS.sessions} />
    </svg>
  )
}
