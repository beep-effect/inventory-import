# Own app behind the guard

## Application Overview

The own app (Inventory import) on the local dev server, opened behind the mapping guard of targets/inventory-dev.json. The guard denies /api/auth and refuses every write, so the development sign-in never happens: the app shows its sign-in screen, and a sign-in click is refused before it reaches the server.

## Test Scenarios

### 1. Signed out behind the guard

**Seed:** `packages/tooling/tool/app-map/targets/specs/seed.spec.ts`

#### 1.1. A refused sign-in keeps the person signed out

**File:** `packages/tooling/tool/app-map/targets/specs/refused-sign-in.spec.ts`

**Steps:**
  1. Open http://localhost:5173/
    - expect: The Sign in heading is visible
    - expect: The Test accounts list offers Sign in as Dana Whitfield
  2. Click Sign in as Dana Whitfield
    - expect: An alert says The server could not be reached. Check the connection and try again.
    - expect: The Sign in heading is still visible
