<script setup lang="ts">
import type { Ticker } from '#shared/types'

useHead({ title: 'Manage tickers — Stock' })

interface Identity {
  email: string
  name?: string
}

/**
 * Sign-in is Google OAuth restricted to one account. This page only reflects
 * session state for the UI — every /api/admin route independently verifies the
 * session cookie, so hiding the form is convenience, not the control.
 */
const { data: session, refresh: refreshSession } = await useFetch<{ identity: Identity | null }>(
  '/api/auth/me',
)

const signedIn = computed(() => Boolean(session.value?.identity))

const { data, error, refresh } = await useFetch<{ tickers: Ticker[] }>('/api/admin/tickers', {
  // Skip the request entirely when anonymous, so a 401 is not treated as a fault.
  immediate: false,
})

watch(
  signedIn,
  (value) => {
    if (value) refresh()
  },
  { immediate: true },
)

async function signOut() {
  await $fetch('/api/auth/logout', { method: 'POST' })
  await refreshSession()
  data.value = undefined
}

const form = reactive({
  id: '',
  label: '',
  provider: 'yahoo' as Ticker['provider'],
  providerSymbol: '',
  currency: 'GBP',
  market: 'equity' as Ticker['market'],
  scale: 1,
  backfillYears: 5,
})

const busy = ref(false)
const message = ref<{ kind: 'ok' | 'bad'; text: string } | null>(null)

async function addTicker() {
  busy.value = true
  message.value = null
  try {
    const result = await $fetch<{ rowsWritten: number }>('/api/admin/tickers', {
      method: 'POST',
      body: { ...form },
    })
    message.value = { kind: 'ok', text: `Added ${form.label} with ${result.rowsWritten} bars.` }
    Object.assign(form, { id: '', label: '', providerSymbol: '' })
    await refresh()
  } catch (requestError: unknown) {
    message.value = { kind: 'bad', text: describe(requestError) }
  } finally {
    busy.value = false
  }
}

async function disableTicker(ticker: Ticker) {
  // Soft delete: history is expensive to re-fetch, so bars are kept.
  if (!confirm(`Stop tracking ${ticker.label}? Stored history is kept.`)) return
  busy.value = true
  try {
    await $fetch(`/api/admin/tickers/${ticker.id}`, { method: 'DELETE' })
    await refresh()
  } catch (requestError: unknown) {
    message.value = { kind: 'bad', text: describe(requestError) }
  } finally {
    busy.value = false
  }
}

async function runCollection() {
  busy.value = true
  message.value = null
  try {
    const result = await $fetch<{ status: string; rowsWritten: number }>('/api/admin/collect', {
      method: 'POST',
      body: {},
    })
    message.value = {
      kind: result.status === 'failed' ? 'bad' : 'ok',
      text: `Collection ${result.status}: ${result.rowsWritten} rows written.`,
    }
  } catch (requestError: unknown) {
    message.value = { kind: 'bad', text: describe(requestError) }
  } finally {
    busy.value = false
  }
}

function describe(requestError: unknown): string {
  const candidate = requestError as { statusMessage?: string; message?: string }
  return candidate.statusMessage ?? candidate.message ?? 'Request failed'
}

/** LSE tickers are quoted in pence, which is the usual reason to set a scale. */
const scaleHint = computed(() =>
  form.providerSymbol.toUpperCase().endsWith('.L') && form.scale === 1
    ? 'LSE symbols are usually quoted in pence — consider a scale of 0.01 to store GBP.'
    : null,
)
</script>

<template>
  <main class="page">
    <p class="back"><NuxtLink to="/">← All tickers</NuxtLink></p>
    <div class="page-header">
      <h1>Manage tickers</h1>
      <p v-if="signedIn" class="subtitle signed-in">
        {{ session?.identity?.email }}
        <button type="button" class="link-button" @click="signOut">Sign out</button>
      </p>
    </div>

    <!-- Anonymous: the only thing on offer is signing in. -->
    <section v-if="!signedIn" class="card signin">
      <h2>Sign in required</h2>
      <p class="muted">
        This area is restricted to a single Google account. Everything else on the site is public.
      </p>
      <a class="button-link" href="/api/auth/login?redirect=/admin">Sign in with Google</a>
    </section>

    <template v-else>
      <p v-if="error" class="error">
        {{ error.statusMessage ?? error.message }}
      </p>

      <p v-if="message" :class="message.kind === 'ok' ? 'ok' : 'error'">{{ message.text }}</p>

      <section class="card">
        <h2>Tracked</h2>
        <div class="scroll-x">
          <table>
            <thead>
              <tr>
                <th scope="col">Label</th>
                <th scope="col">Symbol</th>
                <th scope="col">Provider</th>
                <th scope="col">Currency</th>
                <th scope="col">Scale</th>
                <th scope="col">Enabled</th>
                <th scope="col"></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="ticker in data?.tickers ?? []" :key="ticker.id">
                <td>{{ ticker.label }}</td>
                <td>{{ ticker.providerSymbol }}</td>
                <td>{{ ticker.provider }}</td>
                <td>{{ ticker.currency }}</td>
                <td>{{ ticker.scale }}</td>
                <td>{{ ticker.enabled ? 'yes' : 'no' }}</td>
                <td>
                  <button
                    v-if="ticker.enabled"
                    type="button"
                    class="link-button"
                    :disabled="busy"
                    @click="disableTicker(ticker)"
                  >
                    Stop tracking
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="actions">
          <button type="button" :disabled="busy" @click="runCollection">Run collection now</button>
        </p>
      </section>

      <section class="card form-card">
        <h2>Add a ticker</h2>
        <form @submit.prevent="addTicker">
          <label>Id (slug)<input v-model="form.id" required pattern="[a-z0-9-]+" /></label>
          <label>Label<input v-model="form.label" required /></label>
          <label>
            Provider
            <select v-model="form.provider">
              <option value="yahoo">yahoo</option>
              <option value="coingecko">coingecko</option>
            </select>
          </label>
          <label>Provider symbol<input v-model="form.providerSymbol" required /></label>
          <label>Currency<input v-model="form.currency" required maxlength="3" /></label>
          <label>
            Market
            <select v-model="form.market">
              <option value="equity">equity</option>
              <option value="crypto">crypto</option>
            </select>
          </label>
          <label>Scale<input v-model.number="form.scale" type="number" step="0.0001" /></label>
          <label>
            Backfill years
            <input v-model.number="form.backfillYears" type="number" min="0" max="10" />
          </label>
          <p v-if="scaleHint" class="hint muted">{{ scaleHint }}</p>
          <button type="submit" :disabled="busy">
            {{ busy ? 'Working…' : 'Add and backfill' }}
          </button>
        </form>
      </section>
    </template>
  </main>
</template>

<style scoped>
.back {
  font-size: 13px;
  margin: 0 0 12px;
}

h2 {
  font-size: 15px;
  font-weight: 600;
  margin: 0 0 12px;
}

.card + .card {
  margin-top: 16px;
}

.form-card form {
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  align-items: end;
}

label {
  display: grid;
  gap: 4px;
  font-size: 12px;
  color: var(--text-secondary);
}

input,
select {
  font: inherit;
  font-size: 14px;
  padding: 7px 9px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--page-plane);
  color: var(--text-primary);
}

button {
  font: inherit;
  font-size: 13px;
  font-weight: 550;
  padding: 8px 14px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--series-1);
  color: #fff;
  cursor: pointer;
}

button:disabled {
  opacity: 0.6;
  cursor: default;
}

.link-button {
  background: none;
  border: 0;
  color: var(--delta-down);
  padding: 0;
  text-decoration: underline;
}

.actions {
  margin: 14px 0 4px;
}

.hint {
  grid-column: 1 / -1;
  font-size: 12px;
  margin: 0;
}

.signed-in {
  display: inline-flex;
  gap: 10px;
  align-items: baseline;
  margin: 0;
}

.signin {
  max-width: 520px;
}

.signin p {
  font-size: 13px;
  margin: 0 0 16px;
}

.button-link {
  display: inline-block;
  font-size: 13px;
  font-weight: 550;
  padding: 9px 16px;
  border-radius: 6px;
  background: var(--series-1);
  color: #fff;
  text-decoration: none;
}

.ok {
  color: var(--delta-up);
}

.error {
  color: var(--delta-down);
}
</style>
