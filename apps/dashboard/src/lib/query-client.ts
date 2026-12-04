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

import { MutationCache, QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuthStore } from '../stores/auth'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1 },
  },
  mutationCache: new MutationCache({
    // A change that fails must never look like one that happened
    onError: (error, _variables, _result, mutation) => {
      if (!mutation.options.onError) toast.error(error.message)
    },
  }),
})

// What one account fetched is never shown to the next
useAuthStore.subscribe((state, previous) => {
  if (previous.user && state.user?.id !== previous.user.id) queryClient.clear()
})
