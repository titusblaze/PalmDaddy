import { createHash, createSign, randomBytes, randomInt } from 'node:crypto'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { products as seedProducts } from '../src/data/products.js'

// Load local .env without adding a runtime dependency. Real deployments should
// inject these values through their environment/secret manager.
try {
  const envText = await readFile(new URL('../.env', import.meta.url), 'utf8')
  for (const line of envText.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '')
  }
} catch { /* .env is optional */ }

let serviceAccountCredentials = {}
try {
  if (process.env.GOOGLE_SERVICE_ACCOUNT_FILE) {
    serviceAccountCredentials = JSON.parse(await readFile(resolve(process.cwd(), process.env.GOOGLE_SERVICE_ACCOUNT_FILE), 'utf8'))
  }
} catch { /* Missing or invalid key file is reported as an API configuration error when Sheets is used. */ }

const PORT = Number(process.env.PORT || process.env.API_PORT || 3001)
const SPREADSHEET_ID = process.env.GOOGLE_SHEETS_SPREADSHEET_ID
const GOOGLE_APPS_SCRIPT_URL = process.env.GOOGLE_APPS_SCRIPT_URL
const APPS_SCRIPT_API_KEY = process.env.APPS_SCRIPT_API_KEY
const ADMIN_ID = process.env.ADMIN_ID
const SERVICE_ACCOUNT_EMAIL = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || serviceAccountCredentials.client_email
const SERVICE_ACCOUNT_PRIVATE_KEY = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.replace(/\\n/g, '\n') || serviceAccountCredentials.private_key
const ADMIN_API_KEY = process.env.ADMIN_API_KEY
const SHOP_LOCATION = process.env.SHOP_LOCATION || 'Palm Daddy Kiosk, Bangalore, Karnataka'
const SHOP_LATITUDE = Number(process.env.SHOP_LATITUDE || 12.842830)
const SHOP_LONGITUDE = Number(process.env.SHOP_LONGITUDE || 77.639483)
const NOMINATIM_USER_AGENT =
  process.env.NOMINATIM_USER_AGENT || 'PalmDaddyDeliveryCheck/1.0 (customer delivery eligibility)'
const deliveryCheckCache = new Map()
const loginFailures = new Map()
const LOGIN_WINDOW_MS = 15 * 60 * 1000
const LOGIN_MAX_FAILURES = 5

const SHEETS = {
  Orders: ['Order ID', 'Created At', 'Customer Name', 'Phone', 'Order Type', 'Shop Location', 'Delivery Address', 'Table Number', 'Preferred Time', 'Product ID', 'Product Name', 'Category', 'Quantity', 'Unit Price', 'Line Total', 'Order Total', 'Status', 'Amount Received', 'Payment Mode', 'Completed At', 'Order Channel', 'Packing Quantity', 'Packing Rate', 'Packing Charge'],
  Products: ['Product ID', 'Name', 'Category', 'Detail', 'Description', 'Ingredients', 'Price', 'Image URL', 'Active', 'Featured', 'Feature Eyebrow', 'Feature Title', 'Feature Description', 'Tag'],
  'Site Settings': ['Setting Key', 'Value', 'Field Type', 'Section', 'Description', 'Public'],
  Reports: ['Period', 'Date', 'Orders', 'Cancelled Orders', 'Revenue', 'Amount Received', 'Units Sold', 'Average Order Value'],
  'Staff Access': ['Staff ID', 'Staff Name', 'Key SHA-256', 'Active', 'Created At', 'Last Used'],
}

const DEFAULT_SETTINGS = [
  ['brand_name', 'Palm Daddy', 'text', 'Brand', 'Business name shown across the website', true],
  ['logo_url', '/palm-daddy-logo.png', 'image', 'Brand', 'Brand logo image URL', true],
  ['hero_image_url', 'https://res.cloudinary.com/db3qhuau/image/upload/v1796051273/Hero_Image.png', 'image', 'Hero', 'Full-width homepage hero image', true],
  ['hero_eyebrow', 'FRESH FROM THE PALM', 'text', 'Hero', 'Small label above the hero title', true],
  ['hero_title', 'Palm Nectar\\nReimagined.', 'textarea', 'Hero', 'Main homepage heading; use \\n for a line break', true],
  ['hero_description', 'Refreshing, natural beverages crafted with fresh Pathaneer (Neera) – the pure nectar of the palmyra palm.', 'textarea', 'Hero', 'Homepage introduction', true],
  ['hero_button_text', 'Explore Our Drinks', 'text', 'Hero', 'Hero call-to-action text', true],
  ['hero_benefit_1', 'Fresh Pathaneer (Neera)', 'text', 'Hero Benefits', 'First benefit label', true],
  ['hero_benefit_2', 'Naturally Refreshing', 'text', 'Hero Benefits', 'Second benefit label', true],
  ['hero_benefit_3', 'Rich in Vitamins & Minerals', 'text', 'Hero Benefits', 'Third benefit label', true],
  ['hero_benefit_4', 'Cool. Rehydrate. Energize.', 'text', 'Hero Benefits', 'Fourth benefit label', true],
  ['drinks_title', 'Our Signature Drinks', 'text', 'Our Drinks', 'Product collection heading', true],
  ['drinks_subtitle', 'A modern beverage collection crafted with Pathaneer, natural flavours and real ingredients.', 'textarea', 'Our Drinks', 'Product collection introduction', true],
  ['coffee_feature_eyebrow', 'THE', 'text', 'Coffee Feature', 'Small coffee feature label', true],
  ['coffee_feature_title', 'PRE-GAME COFFEE SHOT', 'text', 'Coffee Feature', 'Coffee feature heading', true],
  ['coffee_feature_description', 'A bold, 60 ml shot of pure coffee to kickstart your game. Strong. Smooth. Focused.', 'textarea', 'Coffee Feature', 'Coffee feature description', true],
  ['coffee_feature_price', '70', 'number', 'Coffee Feature', 'Coffee feature price in rupees', true],
  ['story_image_url', 'https://res.cloudinary.com/db3qhuau/image/upload/v1796039611/Story_Section_Image.png', 'image', 'Story', 'Pathaneer story image', true],
  ['story_title', 'The Pathaneer Story', 'text', 'Story', 'Story section heading', true],
  ['story_description', 'Pathaneer (Neera) is the fresh, natural nectar of the palmyra palm — light, subtly sweet and rich in natural goodness. At Palm Daddy, we bring this heritage ingredient to life through modern, refreshing beverages for today’s generation.', 'textarea', 'Story', 'Story section copy', true],
  ['palm_story_image_url', 'https://res.cloudinary.com/db3qhuau/image/upload/v1796039614/The_Man_Image.png', 'image', 'Our Palm Daddy', 'Our Palm Daddy background image', true],
  ['palm_story_eyebrow', 'THE MAN BEHIND THE NAME', 'text', 'Our Palm Daddy', 'Small label above the heading', true],
  ['palm_story_title', 'Our Palm Daddy', 'text', 'Our Palm Daddy', 'Section heading', true],
  ['palm_story_paragraph_1', 'Palm Daddy is inspired by this remarkable man — a true son of the palmyra land.', 'textarea', 'Our Palm Daddy', 'First story paragraph', true],
  ['palm_story_paragraph_2', 'For years, he has lived in tune with the palm, climbing, tapping and sharing the purity of Pathaneer with his community.', 'textarea', 'Our Palm Daddy', 'Second story paragraph', true],
  ['palm_story_paragraph_3', 'His simplicity, strength and deep respect for nature taught us the value of what the palmyra gives — a natural, nourishing drink that fuels life, even in the harshest heat.', 'textarea', 'Our Palm Daddy', 'Third story paragraph', true],
  ['coffee_background_url', 'https://res.cloudinary.com/db3qhuau/image/upload/v1796055453/CoffeeBackground.png', 'image', 'Coffee Feature', 'Coffee shot card background image', true],
  ['find_us_title', 'Find Us', 'text', 'Find Us', 'Find Us section title', true],
  ['shop_location', 'Palm Daddy Kiosk, Bangalore, Karnataka', 'text', 'Find Us', 'Shop address shown to customers', true],
  ['shop_map_url', '', 'url', 'Find Us', 'Google Maps location link', true],
  ['opening_hours', 'Open Daily · 11:00 AM – 9:00 PM', 'text', 'Find Us', 'Store opening hours', true],
  ['whatsapp_number', '919042210988', 'text', 'Contact', 'WhatsApp number with country code, digits only', true],
  ['instagram_url', 'https://instagram.com/palmdaddy', 'url', 'Contact', 'Instagram profile URL', true],
  ['instagram_handle', '@palmdaddy', 'text', 'Contact', 'Instagram handle shown on site', true],
  ['facebook_url', '', 'url', 'Contact', 'Facebook profile URL', true],
  ['footer_tagline', 'Not Your Ordinary Refreshment.', 'text', 'Footer', 'Footer closing tagline', true],
  ['delivery_distance_limit_km', '13', 'number', 'Delivery Settings', 'Standard delivery distance limit (km)', false],
  ['delivery_extended_time_limit_minutes', '45', 'number', 'Delivery Settings', 'Maximum route time beyond the standard distance (minutes)', false],
  ['packing_charge_per_product', '0', 'number', 'POS & Billing', 'Fixed packing charge for each product packed (₹). Staff selects packed product quantity at payment.', false],
  ['upi_id', '', 'text', 'Checkout & Payments', 'Business UPI ID used for customer payment instructions', false],
  ['upi_display_name', 'Palm Daddy', 'text', 'Checkout & Payments', 'Name displayed with the UPI payment details', false],
  ['online_payment_enabled', 'false', 'toggle', 'Checkout & Payments', 'Enable or disable online payment at customer checkout', false],
  ['payment_commission_enabled', 'false', 'toggle', 'Checkout & Payments', 'Include the configured payment processing amount within the checkout packing and handling fee', false],
  ['payment_commission_rate', '2', 'number', 'Checkout & Payments', 'Estimated payment processing rate (%) added to the packing and handling fee when enabled', false],
  ['checkout_base_packing_charge', '10', 'number', 'Checkout & Payments', 'Base packing and handling fee per customer order (₹)', false],
  ['gst_enabled', 'false', 'toggle', 'Tax Settings', 'Enable GST calculation at customer checkout', false],
  ['gst_percentage', '', 'number', 'Tax Settings', 'Applicable GST rate (%) configured for the business', false],
  ['gstin', '', 'text', 'Tax Settings', 'Business GSTIN', false],
  ['gst_calculation_mode', 'exclusive', 'select', 'Tax Settings', 'Whether GST is added on top or already included in displayed prices', false],
]

const MAX_BODY_BYTES = 1024 * 1024
let cachedAccessToken
let accessTokenExpiresAt = 0

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(body))
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0

    req.on('data', chunk => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Request body too large.'), { status: 413 }))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })

    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'))
      } catch {
        reject(Object.assign(new Error('Request body must be valid JSON.'), { status: 400 }))
      }
    })

    req.on('error', reject)
  })
}

function base64Url(value) {
  return Buffer.from(value).toString('base64url')
}

async function getGoogleAccessToken() {
  if (cachedAccessToken && Date.now() < accessTokenExpiresAt - 60000) return cachedAccessToken

  if (!SERVICE_ACCOUNT_EMAIL || !SERVICE_ACCOUNT_PRIVATE_KEY) {
    throw Object.assign(new Error('Google Sheets service account is not configured.'), { status: 503 })
  }

  const now = Math.floor(Date.now() / 1000)
  const assertionBase = `${base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${base64Url(JSON.stringify({
    iss: SERVICE_ACCOUNT_EMAIL,
    scope: 'https://www.googleapis.com/auth/spreadsheets',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }))}`

  const signer = createSign('RSA-SHA256')
  signer.update(assertionBase)
  signer.end()

  const assertion = `${assertionBase}.${signer.sign(SERVICE_ACCOUNT_PRIVATE_KEY, 'base64url')}`

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  })

  const result = await response.json()

  if (!response.ok || !result.access_token) {
    throw Object.assign(new Error('Google Sheets authorization failed. Check service account settings.'), { status: 502 })
  }

  cachedAccessToken = result.access_token
  accessTokenExpiresAt = Date.now() + Number(result.expires_in || 3600) * 1000

  return cachedAccessToken
}

async function sheetsRequest(path, options = {}) {
  if (!SPREADSHEET_ID) {
    throw Object.assign(new Error('GOOGLE_SHEETS_SPREADSHEET_ID is not configured.'), { status: 503 })
  }

  const token = await getGoogleAccessToken()

  const response = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(SPREADSHEET_ID)}${path}`,
    {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    },
  )

  const result = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw Object.assign(new Error(result.error?.message || 'Google Sheets request failed. Check sheet sharing and API access.'), { status: 502 })
  }

  return result
}

async function appsScriptCall(action, payload = {}) {
  if (!GOOGLE_APPS_SCRIPT_URL || !APPS_SCRIPT_API_KEY) {
    throw Object.assign(new Error('Apps Script URL and API key are not configured in .env.'), { status: 503 })
  }

  const response = await fetch(GOOGLE_APPS_SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey: APPS_SCRIPT_API_KEY, action, ...payload }),
    redirect: 'follow',
  })

  const result = await response.json().catch(() => null)

  if (!response.ok || !result) {
    throw Object.assign(new Error('Apps Script API did not return JSON. Check the deployed /exec URL and access setting.'), { status: 502 })
  }

  if (!result.ok) {
    throw Object.assign(new Error(result.error || 'Apps Script request failed.'), { status: result.status || 502 })
  }

  return result
}

function encodedRange(tab, range = 'A:Z') {
  return encodeURIComponent(`'${tab.replaceAll("'", "''")}'!${range}`)
}

async function readTab(tab) {
  if (GOOGLE_APPS_SCRIPT_URL) return (await appsScriptCall('readTab', { tab })).values || []

  const result = await sheetsRequest(`/values/${encodedRange(tab)}`)
  return result.values || []
}

async function appendRows(tab, values) {
  if (!values.length) return

  if (GOOGLE_APPS_SCRIPT_URL) {
    await appsScriptCall('appendRows', { tab, values })
    return
  }

  await sheetsRequest(
    `/values/${encodedRange(tab)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      body: JSON.stringify({ majorDimension: 'ROWS', values }),
    },
  )
}

async function writeRange(tab, range, values) {
  if (GOOGLE_APPS_SCRIPT_URL) {
    await appsScriptCall('writeRange', { tab, range, values })
    return
  }

  await sheetsRequest(
    `/values/${encodedRange(tab, range)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      body: JSON.stringify({ majorDimension: 'ROWS', values }),
    },
  )
}

function columnName(number) {
  let name = ''

  for (let n = number; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name
  }

  return name
}

function rowToProduct(row) {
  return {
    id: row[0],
    name: row[1],
    category: row[2],
    detail: row[3],
    description: row[4],
    ingredients: safeIngredients(row[5]),
    price: Number(row[6] || 0),
    image: row[7],
    active: String(row[8]).toLowerCase() !== 'false',
    featured: String(row[9]).toLowerCase() === 'true',
    featureEyebrow: row[10] || '',
    featureTitle: row[11] || '',
    featureDescription: row[12] || '',
    tag: row[13] || '',
  }
}

function safeIngredients(value) {
  try {
    const parsed = JSON.parse(value || '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return String(value || '').split(',').map(x => x.trim()).filter(Boolean)
  }
}

function productRow(p) {
  return [
    p.id, p.name, p.category || 'Pathaneer', p.detail || '',
    p.description || '', JSON.stringify(p.ingredients || []),
    Number(p.price || 0), p.image || '', p.active !== false,
    Boolean(p.featured), p.featureEyebrow || '', p.featureTitle || '',
    p.featureDescription || '', p.tag || '',
  ]
}

function slugify(value) {
  return String(value).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

function validateProduct(input, existing = {}) {
  const p = { ...existing, ...input }

  p.id = slugify(p.id || p.name)
  p.name = String(p.name || '').trim()
  p.category = String(p.category || 'Pathaneer').trim()
  p.detail = String(p.detail || '').trim()
  p.description = String(p.description || '').trim()
  p.ingredients = Array.isArray(p.ingredients)
    ? p.ingredients.map(x => String(x).trim()).filter(Boolean)
    : String(p.ingredients || '').split(',').map(x => x.trim()).filter(Boolean)
  p.price = Number(p.price)
  p.image = String(p.image || '').trim()
  p.active = p.active !== false
  p.featured = Boolean(p.featured)
  p.tag = String(p.tag || '').trim()

  if (!p.id || !p.name || !p.category || !Number.isFinite(p.price) || p.price < 0 || !p.image) {
    throw new Error('Product needs a name, category, valid price, and image URL.')
  }

  return p
}

async function readProducts() {
  const rows = await readTab('Products')
  return rows.slice(1).filter(row => row[0]).map(rowToProduct)
}

async function getSheetMeta() {
  return sheetsRequest('?fields=sheets(properties(sheetId,title))')
}

async function ensureSheetTabs() {
  if (GOOGLE_APPS_SCRIPT_URL) {
    await appsScriptCall('ensureTabs', { sheets: SHEETS })

    const productRows = await readTab('Products')

    if (productRows.length <= 1) {
      await appendRows('Products', seedProducts.map(p =>
        productRow({ ...p, category: p.category || 'Pathaneer', active: true }),
      ))
    }

    await ensureDefaultSettings()
    return
  }

  const meta = await getSheetMeta()
  const existing = new Set((meta.sheets || []).map(s => s.properties.title))
  const requests = Object.keys(SHEETS)
    .filter(title => !existing.has(title))
    .map(title => ({ addSheet: { properties: { title } } }))

  if (requests.length) {
    await sheetsRequest(':batchUpdate', {
      method: 'POST',
      body: JSON.stringify({ requests }),
    })
  }

  for (const [tab, headers] of Object.entries(SHEETS)) {
    const values = await readTab(tab)
    const range = `A1:${columnName(headers.length)}1`

    if (!values.length) {
      await writeRange(tab, range, [headers])
    } else if (values[0].length < headers.length) {
      await writeRange(tab, range, [headers])
    }
  }

  const productRows = await readTab('Products')

  if (productRows.length <= 1) {
    await appendRows('Products', seedProducts.map(p =>
      productRow({ ...p, category: p.category || 'Pathaneer', active: true }),
    ))
  }

  await ensureDefaultSettings()
}

async function ensureDefaultSettings() {
  const settingsRows = await readTab('Site Settings')
  const existingKeys = new Set(settingsRows.slice(1).map(row => String(row[0] || '')))
  const missingSettings = DEFAULT_SETTINGS.filter(row => !existingKeys.has(row[0]))

  if (missingSettings.length) {
    await appendRows('Site Settings', missingSettings)
  }
}

function getSettingValue(rows, key, fallback) {
  const row = rows.find((item) => String(item[0] || '') === key)
  return row && String(row[1] ?? '').trim() !== '' ? String(row[1]).trim() : String(fallback)
}

function parseClockTime(value) {
  const match = String(value || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i)
  if (!match) return null

  let hour = Number(match[1])
  const minute = Number(match[2])
  const meridiem = (match[3] || '').toUpperCase()

  if (minute < 0 || minute > 59) return null

  if (meridiem) {
    if (hour < 1 || hour > 12) return null
    if (meridiem === 'AM') hour = hour === 12 ? 0 : hour
    else hour = hour === 12 ? 12 : hour + 12
  } else if (hour < 0 || hour > 23) {
    return null
  }

  return hour * 60 + minute
}

function parseOpeningHours(value) {
  const matches = [...String(value || '').matchAll(/(\d{1,2}:\d{2})\s*(AM|PM)?/gi)]
  if (matches.length < 2) return null

  const openingText = `${matches[0][1]}${matches[0][2] ? ` ${matches[0][2]}` : ''}`
  const closingText = `${matches[1][1]}${matches[1][2] ? ` ${matches[1][2]}` : ''}`

  const openingMinutes = parseClockTime(openingText)
  const closingMinutes = parseClockTime(closingText)

  if (openingMinutes === null || closingMinutes === null || openingMinutes === closingMinutes) return null

  return { openingMinutes, closingMinutes }
}

async function getShopOrderStatus() {
  const rows = await readTab('Site Settings')

  const openingHours = getSettingValue(
    rows,
    'opening_hours',
    'Open Daily · 11:00 AM – 9:00 PM',
  )

  const parsed = parseOpeningHours(openingHours)

  if (!parsed) {
    throw Object.assign(
      new Error('Shop opening hours are not configured correctly. Please update Opening hours in Admin Settings.'),
      { status: 503 },
    )
  }

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date())

  const currentHour = Number(parts.find(part => part.type === 'hour')?.value)
  const currentMinute = Number(parts.find(part => part.type === 'minute')?.value)
  const currentMinutes = currentHour * 60 + currentMinute

  const { openingMinutes, closingMinutes } = parsed

  const isOpen = currentMinutes >= openingMinutes && currentMinutes < closingMinutes

  // Delivery closes one hour before shop closing.
  const deliveryCutoff = closingMinutes - 60
  const deliveryOpen = isOpen && currentMinutes < deliveryCutoff

  const formatTime = minutes => {
    const normalized = ((minutes % 1440) + 1440) % 1440
    const hour = Math.floor(normalized / 60)
    const minute = normalized % 60

    const period = hour >= 12 ? 'pm' : 'am'
    const displayHour = hour % 12 || 12

    return `${displayHour}:${String(minute).padStart(2, '0')} ${period}`
  }

  let message = ''

  if (!isOpen) {
    message = `Sorry...! Time Out 🌙 Today's ordering time has ended. Please visit us again during our opening hours (${formatTime(openingMinutes)} – ${formatTime(closingMinutes)}).`
  } else if (!deliveryOpen) {
    message = `Home delivery is closed for today. Pickup and walk-in orders are available until ${formatTime(closingMinutes)}.`
  }

  return {
    isOpen,
    deliveryOpen,
    openingHours,
    openingTime: formatTime(openingMinutes),
    closingTime: formatTime(closingMinutes),
    deliveryClosingTime: formatTime(deliveryCutoff),
    message,
  }
}

async function getDeliverySettings() {
  const rows = await readTab('Site Settings')

  const distanceLimitKm = Number(
    getSettingValue(rows, 'delivery_distance_limit_km', 13),
  )

  const extendedTimeLimitMinutes = Number(
    getSettingValue(rows, 'delivery_extended_time_limit_minutes', 45),
  )

  if (
    !Number.isFinite(distanceLimitKm) ||
    distanceLimitKm <= 0 ||
    !Number.isFinite(extendedTimeLimitMinutes) ||
    extendedTimeLimitMinutes <= 0
  ) {
    throw Object.assign(new Error('Delivery settings are not configured correctly.'), {
      status: 503,
    })
  }

  return { distanceLimitKm, extendedTimeLimitMinutes }
}

async function geocodeDeliveryAddress(address) {
  const normalizedAddress = String(address || '').trim()

  if (normalizedAddress.length < 5 || normalizedAddress.length > 500) {
    throw Object.assign(
      new Error('Enter a complete delivery address, including the PIN code.'),
      { status: 400 }
    )
  }

  const cacheKey = normalizedAddress.toLowerCase()
  const cached = deliveryCheckCache.get(cacheKey)

  if (cached && cached.expiresAt > Date.now()) {
    return cached.coordinates
  }

  // Extract Indian 6-digit PIN code.
  const pinMatch = normalizedAddress.match(/\b[1-9][0-9]{5}\b/)
  const pinCode = pinMatch?.[0] || ''

  // First search complete address, then PIN code.
  const queries = [normalizedAddress]

  if (pinCode) {
    queries.push(`${pinCode}, India`)
  }

  let results = []
  let usedPinFallback = false

  for (const searchText of queries) {
    const query = new URL('https://nominatim.openstreetmap.org/search')

    query.searchParams.set('format', 'jsonv2')
    query.searchParams.set('limit', '5')
    query.searchParams.set('countrycodes', 'in')
    query.searchParams.set('q', searchText)

    const response = await fetch(query, {
      headers: {
        'User-Agent': NOMINATIM_USER_AGENT,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    })

    if (!response.ok) {
      throw Object.assign(
        new Error('Address checking is temporarily unavailable. Please try again.'),
        { status: 503 }
      )
    }

    results = await response.json()

    if (Array.isArray(results) && results.length) {
      usedPinFallback = searchText !== normalizedAddress
      break
    }
  }

  if (!Array.isArray(results) || !results.length) {
    throw Object.assign(
      new Error(
        pinCode
          ? 'We could not locate this address or PIN code. Please check and try again.'
          : 'We could not locate this address. Please include your PIN code and try again.'
      ),
      { status: 400 }
    )
  }

  const coordinates = {
    latitude: Number(results[0].lat),
    longitude: Number(results[0].lon),
    usedPinFallback,
  }

  if (
    !Number.isFinite(coordinates.latitude) ||
    !Number.isFinite(coordinates.longitude)
  ) {
    throw Object.assign(
      new Error('We could not verify this delivery address. Please try again.'),
      { status: 400 }
    )
  }

  deliveryCheckCache.set(cacheKey, {
    coordinates,
    expiresAt: Date.now() + 30 * 60 * 1000,
  })

  return coordinates
}

function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  const earthRadiusKm = 6371
  const toRadians = value => value * Math.PI / 180

  const dLat = toRadians(lat2 - lat1)
  const dLon = toRadians(lon2 - lon1)

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
    Math.cos(toRadians(lat2)) *
    Math.sin(dLon / 2) ** 2

  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

async function getRouteDetails(latitude, longitude) {
  const url = new URL(
    `https://router.project-osrm.org/route/v1/driving/${SHOP_LONGITUDE},${SHOP_LATITUDE};${longitude},${latitude}`,
  )

  url.searchParams.set('overview', 'false')

  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  })

  if (!response.ok) return null

  const result = await response.json()
  const route = result.routes?.[0]

  if (!route) return null

  return {
    distanceKm: route.distance / 1000,
    durationMinutes: route.duration / 60,
  }
}

async function checkDeliveryEligibility(address) {
  const coordinates = await geocodeDeliveryAddress(address)
  const settings = await getDeliverySettings()

  const straightDistanceKm = calculateDistanceKm(
    SHOP_LATITUDE,
    SHOP_LONGITUDE,
    coordinates.latitude,
    coordinates.longitude,
  )

  const route = await getRouteDetails(
    coordinates.latitude,
    coordinates.longitude,
  )

  const distanceKm = route?.distanceKm ?? straightDistanceKm
  const durationMinutes = route?.durationMinutes ?? null

  const eligible =
    distanceKm <= settings.distanceLimitKm ||
    (durationMinutes !== null &&
      durationMinutes <= settings.extendedTimeLimitMinutes)

  return {
    eligible,
    distanceKm: Number(distanceKm.toFixed(2)),
    durationMinutes:
      durationMinutes === null
        ? null
        : Math.round(durationMinutes),
    distanceLimitKm: settings.distanceLimitKm,
    extendedTimeLimitMinutes: settings.extendedTimeLimitMinutes,
    message: eligible
      ? 'Great! Delivery is available to your location.'
      : 'This location is a little far for delivery. You can submit a request for our team to review.',
  }
}

function orderFromInput(input, catalog = seedProducts, status = 'New') {
  const fulfillment = String(input?.fulfillment || '')
  const items = Array.isArray(input?.items) ? input.items : []
  const orderId = String(input?.orderId || '').trim()
  const name = String(input?.name || '').trim()
  const phone = String(input?.phone || '').trim()
  const address = String(input?.address || '').trim()
  const tableNumber = String(input?.tableNumber || '').trim()
  const preferredTime = String(input?.preferredTime || '').trim()

  if (
    !/^PD-[A-Z0-9-]{6,30}$/i.test(orderId) ||
    name.length < 2 ||
    phone.replace(/\D/g, '').length < 10
  ) {
    throw new Error('Enter a valid order ID, customer name, and phone number.')
  }

  if (!['delivery', 'pickup', 'dine-in'].includes(fulfillment)) {
    throw new Error('Choose a valid order type.')
  }

  if (fulfillment === 'delivery' && address.length < 8) {
    throw new Error('Enter a complete delivery address.')
  }

  if (fulfillment === 'dine-in' && !tableNumber) {
    throw new Error('Enter a table number.')
  }

  if (
    fulfillment === 'pickup' &&
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(preferredTime)
  ) {
    throw new Error('Select a valid preferred time for pickup.')
  }

  if (!items.length || items.length > 50) {
    throw new Error('The order needs at least one product.')
  }

  const productById = new Map(
    catalog
      .filter(product => product.active !== false)
      .map(product => [product.id, product])
  )

  const cleanItems = items.map(item => {
    const quantity = Number(item.quantity)
    const product = productById.get(String(item.id || ''))

    if (!product || !Number.isInteger(quantity) || quantity < 1) {
      throw new Error('An order item is invalid or no longer available.')
    }

    const unitPrice = Number(product.price)

    return {
      id: product.id,
      name: product.name,
      category: product.category || 'Pathaneer',
      quantity,
      unitPrice,
      lineTotal: quantity * unitPrice,
    }
  })

  return {
    orderId,
    createdAt: new Date().toISOString(),
    name,
    phone,
    fulfillment,
    address: fulfillment === 'delivery' ? address : '',
    tableNumber: fulfillment === 'dine-in' ? tableNumber : '',
    preferredTime: fulfillment === 'dine-in' ? '' : preferredTime,
    items: cleanItems,
    packingQuantity: fulfillment === 'dine-in' ? 0 : cleanItems.reduce((sum, item) => sum + item.quantity, 0),
    packingRate: fulfillment === 'dine-in' ? 0 : Number(input?.packingRate || 0),
    packingCharge: fulfillment === 'dine-in' ? 0 : Number(input?.packingCharge || 0),
    total: (() => {
      const productSubtotal = cleanItems.reduce((sum, item) => sum + item.lineTotal, 0)
      const requestedTotal = Number(input?.totalAmount)
      if (String(input?.channel || 'Website').toLowerCase() === 'website' && Number.isFinite(requestedTotal) && requestedTotal >= productSubtotal) return Number(requestedTotal.toFixed(2))
      return productSubtotal
    })(),
    status,
  }
}

async function saveOrder(order) {
  let shopLocation = SHOP_LOCATION

  try {
    const settings = await readTab('Site Settings')

    shopLocation =
      settings.find(row => row[0] === 'shop_location')?.[1] ||
      shopLocation
  } catch {
    // Use configured fallback location.
  }

  const rows = order.items.map(item => [
    order.orderId,
    order.createdAt,
    order.name,
    order.phone,
    order.fulfillment,
    shopLocation,
    order.address,
    order.tableNumber,
    order.preferredTime,
    item.id,
    item.name,
    item.category,
    item.quantity,
    item.unitPrice,
    item.lineTotal,
    order.total,
    order.status,
    0,
    '',
    '',
    order.channel || 'Website',
    order.packingQuantity || 0,
    order.packingRate || 0,
    order.packingCharge || 0,
  ])

  await appendRows('Orders', rows)

  if (GOOGLE_APPS_SCRIPT_URL) {
    appsScriptCall('refreshReports').catch(error =>
      console.warn('Report snapshot refresh failed:', error.message)
    )
  }
}

async function getPackingSettings() {
  const rows = await readTab('Site Settings')
  const pricePerProduct = Number(getSettingValue(rows, 'packing_charge_per_product', 0))
  if (!Number.isFinite(pricePerProduct) || pricePerProduct < 0) {
    throw Object.assign(new Error('Packing charge per product must be a valid amount.'), { status: 503 })
  }
  return { pricePerProduct }
}

function parseOrders(rows) {
  return rows
    .slice(1)
    .filter(row => row[0])
    .map(row => ({
      orderId: row[0],
      createdAt: row[1],
      name: row[2],
      phone: row[3],
      fulfillment: row[4],
      shopLocation: row[5],
      address: row[6],
      tableNumber: row[7],
      preferredTime: row[8],
      productId: row[9],
      product: row[10],
      category: row[11],
      quantity: Number(row[12] || 0),
      unitPrice: Number(row[13] || 0),
      lineTotal: Number(row[14] || 0),
      total: Number(row[15] || 0),
      status: row[16] || 'New',
      amountReceived: Number(row[17] || 0),
      paymentMode: row[18] || '',
      completedAt: row[19] || '',
      channel: row[20] || 'Website',
      packingQuantity: Number(row[21] || 0),
      packingRate: Number(row[22] || 0),
      packingCharge: Number(row[23] || 0),
    }))
}

function summarize(orders, period, date) {
  const tzDate = iso =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(iso))

  const allSelected = orders.filter(order => {
    const local = tzDate(order.createdAt)

    return period === 'month'
      ? local.startsWith(date.slice(0, 7))
      : local === date
  })

  const cancelled = allSelected.filter(
    order => order.status === 'Cancelled'
  )

  const selected = allSelected.filter(
    order => !['Cancelled', 'Edited'].includes(order.status)
  )

  const unique = new Map()

  for (const order of selected) {
    if (!unique.has(order.orderId)) {
      unique.set(order.orderId, {
        orderId: order.orderId,
        total: order.total,
        amountReceived: order.amountReceived,
        paymentMode: order.paymentMode,
        createdAt: order.createdAt,
        name: order.name,
        phone: order.phone,
        fulfillment: order.fulfillment,
        status: order.status,
        items: [],
      })
    }

    unique.get(order.orderId).items.push({
      product: order.product,
      category: order.category,
      quantity: order.quantity,
      lineTotal: order.lineTotal,
    })
  }

  const grouped = [...unique.values()]
  const byProduct = {}

  selected.forEach(order => {
    const key = order.product || 'Unknown'

    byProduct[key] ||= {
      product: key,
      category: order.category,
      units: 0,
      revenue: 0,
    }

    byProduct[key].units += order.quantity
    byProduct[key].revenue += order.lineTotal
  })

  return {
    period,
    date,
    orderCount: grouped.length,
    cancelledOrders: new Set(
      cancelled.map(order => order.orderId)
    ).size,
    revenue: grouped.reduce((sum, order) => sum + order.total, 0),
    amountReceived: grouped.reduce(
      (sum, order) => sum + order.amountReceived,
      0
    ),
    cashReceived: grouped
      .filter(order => order.paymentMode === 'Cash')
      .reduce((sum, order) => sum + order.amountReceived, 0),
    onlineReceived: grouped
      .filter(order => order.paymentMode === 'QR Pay')
      .reduce((sum, order) => sum + order.amountReceived, 0),
    unitsSold: selected.reduce(
      (sum, order) => sum + order.quantity,
      0
    ),
    averageOrderValue: grouped.length
      ? Math.round(
          grouped.reduce((sum, order) => sum + order.total, 0) /
          grouped.length
        )
      : 0,
    topProducts: Object.values(byProduct).sort(
      (a, b) => b.units - a.units
    ),
    orders: grouped.sort(
      (a, b) => b.createdAt.localeCompare(a.createdAt)
    ),
  }
}

async function requireRole(req, allowedRoles, checkOwnerId = false) {
  const bearer = req.headers.authorization || ''

  let role =
    bearer === `Bearer ${ADMIN_API_KEY}` && ADMIN_API_KEY
      ? 'owner'
      : ''

  if (
    role === 'owner' &&
    checkOwnerId &&
    (!ADMIN_ID || String(req.headers['x-admin-id'] || '') !== ADMIN_ID)
  ) {
    throw Object.assign(new Error('Owner ID is invalid.'), {
      status: 401,
    })
  }

  if (
    !role &&
    GOOGLE_APPS_SCRIPT_URL &&
    bearer.startsWith('Bearer ')
  ) {
    const verified = await appsScriptCall('verifyStaffKey', {
      staffKey: bearer.slice(7),
    })

    if (verified.valid) {
      role = 'staff'
      req.staffName = verified.name || 'Staff'
    }
  }

  if (!role) {
    throw Object.assign(new Error('Login key is invalid.'), {
      status: 401,
    })
  }

  if (!allowedRoles.includes(role)) {
    throw Object.assign(
      new Error('This action requires owner access.'),
      { status: 403 }
    )
  }

  return role
}

// Serialize staff order writes in this Node process so rapid duplicate requests
// cannot both pass the duplicate-ID check before either appends to Google Sheets.
let staffOrderWriteQueue = Promise.resolve()
function withStaffOrderWriteLock(task) {
  const run = staffOrderWriteQueue.then(task, task)
  staffOrderWriteQueue = run.catch(() => {})
  return run
}

const server = createServer(async (req, res) => {
  const allowedOrigin = process.env.CORS_ORIGIN

  if (
    req.headers.origin &&
    allowedOrigin &&
    req.headers.origin === allowedOrigin
  ) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin)
    res.setHeader('Vary', 'Origin')

    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Admin-Id'
    )

    res.setHeader(
      'Access-Control-Allow-Methods',
      'GET, POST, PUT, PATCH, DELETE, OPTIONS'
    )
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }

  const url = new URL(req.url, 'http://localhost')

  try {
    if (req.method === 'GET' && url.pathname === '/api/health') {
      sendJson(res, 200, {
        ok: true,
        sheetsConfigured: Boolean(
          (GOOGLE_APPS_SCRIPT_URL && APPS_SCRIPT_API_KEY) ||
          (SPREADSHEET_ID &&
            SERVICE_ACCOUNT_EMAIL &&
            SERVICE_ACCOUNT_PRIVATE_KEY)
        ),
        adminConfigured: Boolean(ADMIN_API_KEY),
        appsScriptConfigured: Boolean(
          GOOGLE_APPS_SCRIPT_URL && APPS_SCRIPT_API_KEY
        ),
      })

      return
    }

    if (req.method === 'GET' && url.pathname === '/api/auth/verify') {
      const client = req.socket.remoteAddress || 'unknown'
      const attempts = loginFailures.get(client)

      if (
        attempts &&
        attempts.resetAt > Date.now() &&
        attempts.count >= LOGIN_MAX_FAILURES
      ) {
        throw Object.assign(
          new Error('Too many failed sign-in attempts. Try again in 15 minutes.'),
          { status: 429 }
        )
      }

      try {
        const role = await requireRole(req, ['owner', 'staff'], true)

        loginFailures.delete(client)

        sendJson(res, 200, {
          ok: true,
          role,
          ...(role === 'staff'
            ? { staffName: req.staffName || 'Staff' }
            : {}),
        })

        return
      } catch (error) {
        if (error.status === 401) {
          const current = loginFailures.get(client)

          if (!current || current.resetAt <= Date.now()) {
            loginFailures.set(client, {
              count: 1,
              resetAt: Date.now() + LOGIN_WINDOW_MS,
            })
          } else {
            current.count++
          }
        }

        throw error
      }
    }

    if (req.method === 'GET' && url.pathname === '/api/settings') {
      const rows = await readTab('Site Settings')

      const settings = Object.fromEntries(
        rows
          .slice(1)
          .filter(row => String(row[5]).toLowerCase() !== 'false')
          .map(row => [row[0], row[1] || ''])
      )

      sendJson(res, 200, { settings })
      return
    }

    if (req.method === 'GET' && url.pathname === '/api/order-status') {
      const status = await getShopOrderStatus()

      sendJson(res, 200, {
        ok: true,
        ...status,
      })

      return
    }

    if (req.method === 'POST' && url.pathname === '/api/delivery/check') {
      const input = await readJson(req)
      const result = await checkDeliveryEligibility(input.address)

      sendJson(res, 200, {
        ok: true,
        eligible: result.eligible,
        message: result.customerMessage,
      })

      return
    }

    if (req.method === 'GET' && url.pathname === '/api/products') {
      const list = await readProducts()

      sendJson(res, 200, {
        products: list.filter(product => product.active),
      })

      return
    }

    if (req.method === 'POST' && url.pathname === '/api/orders') {
      const input = await readJson(req)
      const fulfillment = String(input.fulfillment || '')

      const shopStatus = await getShopOrderStatus()

      if (!shopStatus.isOpen) {
        throw Object.assign(
          new Error(shopStatus.message),
          { status: 409 }
        )
      }

      if (fulfillment === 'delivery' && !shopStatus.deliveryOpen) {
        throw Object.assign(
          new Error(shopStatus.message),
          { status: 409 }
        )
      }

      let orderStatus = 'New'

      if (fulfillment === 'delivery') {
        const deliveryResult = await checkDeliveryEligibility(input.address)

        if (!deliveryResult.eligible) {
          if (input.deliveryUnavailable !== true) {
            throw Object.assign(
              new Error('This address is outside our current delivery range.'),
              { status: 422 }
            )
          }

          orderStatus = 'Too Far - Not Confirmed'
        }
      }

      const catalog = await readProducts()
      const order = orderFromInput(input, catalog, orderStatus)

      await saveOrder(order)

      sendJson(res, 201, {
        ok: true,
        orderId: order.orderId,
        total: order.total,
        savedProducts: order.items.length,
        status: order.status,
      })

      return
    }

        if (url.pathname.startsWith('/api/admin/')) {
      await requireRole(req, ['owner'])
    }

    if (url.pathname.startsWith('/api/staff/')) {
      await requireRole(req, ['owner', 'staff'])
    }

    if (
      req.method === 'POST' &&
      url.pathname === '/api/admin/setup'
    ) {
      await ensureSheetTabs()

      sendJson(res, 200, {
        ok: true,
        tabs: Object.keys(SHEETS),
        seededProducts: seedProducts.length,
      })

      return
    }

    if (
      req.method === 'GET' &&
      url.pathname === '/api/admin/reports'
    ) {
      const period =
        url.searchParams.get('period') === 'month'
          ? 'month'
          : 'day'

      const date =
        url.searchParams.get('date') ||
        new Date().toISOString().slice(0, 10)

      const report = summarize(
        parseOrders(await readTab('Orders')),
        period,
        date
      )

      sendJson(res, 200, report)
      return
    }

    if (
      req.method === 'GET' &&
      url.pathname === '/api/admin/orders'
    ) {
      sendJson(res, 200, {
        orders: parseOrders(await readTab('Orders')),
      })

      return
    }

    if (
      req.method === 'GET' &&
      url.pathname === '/api/staff/orders'
    ) {
      sendJson(res, 200, {
        orders: parseOrders(await readTab('Orders')),
        packingSettings: await getPackingSettings(),
      })

      return
    }

    if (
      req.method === 'POST' &&
      url.pathname === '/api/staff/orders'
    ) {
      const input = await readJson(req)
      const result = await withStaffOrderWriteLock(async () => {
        const orderId = String(input.orderId || '').trim()
        const originalOrderId = String(input.originalOrderId || '').trim()
        const existingRows = await readTab('Orders')
        const existingOrderRows = existingRows.slice(1).filter(row => String(row[0] || '') === orderId)

        if (existingOrderRows.length) {
          if (originalOrderId) {
            const sourceRows = existingRows.map((row, index) => ({ row, index }))
              .filter(entry => entry.index > 0 && String(entry.row[0] || '') === originalOrderId)
            if (!sourceRows.length) throw Object.assign(new Error('Original order was not found.'), { status: 404 })
            if (String(sourceRows[0].row[4] || '').toLowerCase() === 'delivery') {
              throw Object.assign(new Error('Delivery orders cannot be edited.'), { status: 403 })
            }
            for (const entry of sourceRows) {
              if (String(entry.row[16] || '') !== 'Edited') await writeRange('Orders', `Q${entry.index + 1}`, [['Edited']])
            }
          }
          return { ok: true, duplicate: true, orderId, total: Number(existingOrderRows[0][15] || 0), savedProducts: existingOrderRows.length, status: existingOrderRows[0][16] || 'New' }
        }

        if (originalOrderId) {
          if (!/^PD-ED-/i.test(orderId)) throw new Error('Edited orders must use the PD-ED order ID prefix.')
          const sourceRows = existingRows.map((row, index) => ({ row, index }))
            .filter(entry => entry.index > 0 && String(entry.row[0] || '') === originalOrderId)
          if (!sourceRows.length) throw Object.assign(new Error('Original order was not found.'), { status: 404 })
          if (String(sourceRows[0].row[4] || '').toLowerCase() === 'delivery') {
            throw Object.assign(new Error('Delivery orders cannot be edited.'), { status: 403 })
          }
          if (['Completed', 'Cancelled', 'Edited'].includes(String(sourceRows[0].row[16] || 'New'))) {
            throw Object.assign(new Error('This order is no longer eligible for editing.'), { status: 409 })
          }
        }

        const catalog = await readProducts()
        const order = orderFromInput(input, catalog, 'New')
        const allowedChannels = ['Walk-in', 'Phone', 'WhatsApp', 'Instagram']
        const channel = String(input.channel || 'Walk-in')
        if (!allowedChannels.includes(channel)) throw new Error('Choose a valid order channel.')
        order.channel = channel
        await saveOrder(order)

        if (originalOrderId) {
          const latestRows = await readTab('Orders')
          const sourceRows = latestRows.map((row, index) => ({ row, index }))
            .filter(entry => entry.index > 0 && String(entry.row[0] || '') === originalOrderId)
          for (const entry of sourceRows) await writeRange('Orders', `Q${entry.index + 1}`, [['Edited']])
        }
        return { ok: true, duplicate: false, orderId: order.orderId, total: order.total, savedProducts: order.items.length, status: order.status }
      })
      sendJson(res, result.duplicate ? 200 : 201, result)
      return
    }
    if (
      req.method === 'GET' &&
      url.pathname === '/api/admin/settings'
    ) {
      await ensureDefaultSettings()

      const rows = await readTab('Site Settings')

      sendJson(res, 200, {
        settings: rows
          .slice(1)
          .filter(row => row[0])
          .map(row => ({
            key: row[0],
            value: row[1] || '',
            type: row[2] || 'text',
            section: row[3] || '',
            description: row[4] || '',
            isPublic: String(row[5]).toLowerCase() !== 'false',
          })),
      })

      return
    }

    if (
      req.method === 'PUT' &&
      url.pathname === '/api/admin/settings'
    ) {
      const input = await readJson(req)
      const settings = input.settings || {}
      const rows = await readTab('Site Settings')
      let updated = 0

      for (let i = 1; i < rows.length; i++) {
        if (
          Object.prototype.hasOwnProperty.call(settings, rows[i][0])
        ) {
          const value = String(settings[rows[i][0]] ?? '').trim()

          if (value.length > 5000) {
            throw new Error(
              `Setting ${rows[i][0]} is too long.`
            )
          }

          if (!GOOGLE_APPS_SCRIPT_URL) {
            await writeRange(
              'Site Settings',
              `B${i + 1}`,
              [[value]]
            )
          }

          rows[i][1] = value
          updated++
        }
      }

      if (GOOGLE_APPS_SCRIPT_URL) {
        await appsScriptCall('writeSettings', { settings })
      }

      sendJson(res, 200, {
        ok: true,
        updated,
      })

      return
    }

    if (
      req.method === 'GET' &&
      url.pathname === '/api/admin/staff'
    ) {
      const rows = await readTab('Staff Access')

      sendJson(res, 200, {
        staff: rows
          .slice(1)
          .filter(row => row[0])
          .map(row => ({
            id: row[0],
            name: row[1],
            active: String(row[3]).toLowerCase() !== 'false',
            createdAt: row[4],
            lastUsed: row[5],
          })),
      })

      return
    }

    if (
      req.method === 'POST' &&
      url.pathname === '/api/admin/staff'
    ) {
      const input = await readJson(req)
      const name = String(input.name || '').trim()

      if (name.length < 2 || name.length > 100) {
        throw new Error('Enter a staff name.')
      }

      const id = `STAFF-${randomBytes(6).toString('hex').toUpperCase()}`

      const firstName = name
        .split(/\s+/)[0]
        .replace(/[^a-z0-9]/gi, '')

      const keyName = firstName
        ? firstName[0].toUpperCase() + firstName.slice(1)
        : 'Staff'

      const existingHashes = new Set(
        (await readTab('Staff Access'))
          .slice(1)
          .map(row => String(row[2] || ''))
      )

      let key = ''
      let keyHash = ''

      for (let attempt = 0; attempt < 100; attempt++) {
        key = `${keyName}-PD-${String(
          randomInt(0, 10000)
        ).padStart(4, '0')}`

        keyHash = createHash('sha256')
          .update(key)
          .digest('hex')

        if (!existingHashes.has(keyHash)) break

        key = ''
      }

      if (!key) {
        throw Object.assign(
          new Error('Could not generate a unique staff key. Try again.'),
          { status: 503 }
        )
      }

      if (GOOGLE_APPS_SCRIPT_URL) {
        await appsScriptCall('createStaff', {
          staff: {
            id,
            name,
            keyHash,
            createdAt: new Date().toISOString(),
          },
        })
      } else {
        await appendRows('Staff Access', [[
          id,
          name,
          keyHash,
          true,
          new Date().toISOString(),
          '',
        ]])
      }

      sendJson(res, 201, {
        ok: true,
        staff: { id, name },
        key,
      })

      return
    }

    const staffAdminMatch = url.pathname.match(
      /^\/api\/admin\/staff\/([^/]+)$/
    )

    if (
      req.method === 'PATCH' &&
      staffAdminMatch
    ) {
      const id = decodeURIComponent(staffAdminMatch[1])
      const input = await readJson(req)
      const rows = await readTab('Staff Access')

      const index = rows.findIndex(
        (row, i) => i > 0 && row[0] === id
      )

      if (index < 1) {
        throw Object.assign(
          new Error('Staff member was not found.'),
          { status: 404 }
        )
      }

      const active = Boolean(input.active)

      if (GOOGLE_APPS_SCRIPT_URL) {
        await appsScriptCall('setStaffActive', {
          id,
          active,
        })
      } else {
        await writeRange(
          'Staff Access',
          `D${index + 1}`,
          [[active]]
        )
      }

      sendJson(res, 200, {
        ok: true,
        id,
        active,
      })

      return
    }

    const orderMatch = url.pathname.match(
      /^\/api\/admin\/orders\/([^/]+)$/
    )

    if (
      req.method === 'PATCH' &&
      orderMatch
    ) {
      const id = decodeURIComponent(orderMatch[1])
      const patch = await readJson(req)
      const values = await readTab('Orders')

      const matching = values
        .map((row, i) => ({ row, i }))
        .filter(item => item.i > 0 && item.row[0] === id)

      if (!matching.length) {
        throw Object.assign(
          new Error('Order was not found.'),
          { status: 404 }
        )
      }

      const isWebsiteOrder = String(matching[0].row[20] || '').trim().toLowerCase() === 'website'
      if (isWebsiteOrder) {
        if (Object.keys(patch).some(field => field !== 'status')) {
          throw Object.assign(new Error('Website order payment and checkout totals cannot be edited here.'), { status: 403 })
        }
        const fulfillment = String(matching[0].row[4] || '').toLowerCase()
        const currentStatus = String(matching[0].row[16] || 'New')
        const allowedNext = fulfillment === 'delivery' ? ['Dispatched', 'Cancelled'] : ['Completed', 'Cancelled']
        const nextStatus = patch.status === undefined ? currentStatus : String(patch.status)
        if (!allowedNext.includes(nextStatus) && nextStatus !== currentStatus) {
          throw Object.assign(new Error(fulfillment === 'delivery' ? 'Website delivery orders can only be marked Dispatched.' : 'Website pickup orders can only be marked Completed.'), { status: 403 })
        }
        if (nextStatus !== currentStatus) {
          for (const entry of matching) {
            await writeRange('Orders', `Q${entry.i + 1}`, [[nextStatus]])
            if (nextStatus === 'Completed') await writeRange('Orders', `T${entry.i + 1}`, [[new Date().toISOString()]])
          }
        }
        sendJson(res, 200, { ok: true, orderId: id, status: nextStatus, total: Number(matching[0].row[15] || 0), paymentStatus: 'Pending' })
        return
      }

      const status =
        patch.status === undefined
          ? matching[0].row[16] || 'New'
          : String(patch.status)

      if (
        ![
          'New',
          'Confirmed',
          'Preparing',
          'Ready',
          'Completed',
          'Dispatched',
          'Cancelled',
          'Edited',
          'Too Far - Not Confirmed',
        ].includes(status)
      ) {
        throw new Error('Choose a valid order status.')
      }

      const received =
        patch.amountReceived === undefined
          ? Number(matching[0].row[17] || 0)
          : Number(patch.amountReceived)

      const paymentMode =
        patch.paymentMode === undefined
          ? String(matching[0].row[18] || '')
          : String(patch.paymentMode)

      const packingSettings = await getPackingSettings()
      const maxPackingQuantity = matching.reduce((sum, entry) => sum + Number(entry.row[12] || 0), 0)
      const packingQuantity = patch.packingQuantity === undefined
        ? Number(matching[0].row[21] || 0)
        : Number(patch.packingQuantity)
      if (!Number.isInteger(packingQuantity) || packingQuantity < 0 || packingQuantity > maxPackingQuantity) {
        throw new Error(`Packing quantity must be between 0 and ${maxPackingQuantity}.`)
      }
      const packingRate = packingSettings.pricePerProduct
      const packingCharge = packingQuantity * packingRate
      const productTotal = matching.reduce((sum, entry) => sum + Number(entry.row[14] || 0), 0)
      const orderTotal = productTotal + packingCharge

      const completedAt =
        status === 'Completed'
          ? matching[0].row[19] || new Date().toISOString()
          : ''

      if (
        !Number.isFinite(received) ||
        received < 0 ||
        received > orderTotal
      ) {
        throw new Error(
          'Amount received must be between ₹0 and the order total.'
        )
      }

      if (!['', 'Cash', 'QR Pay'].includes(paymentMode)) {
        throw new Error('Choose Cash or QR Pay as the payment mode.')
      }

      if (
        status === 'Completed' &&
        (
          patch.amountReceived === undefined ||
          patch.amountReceived === null ||
          String(patch.amountReceived).trim() === '' ||
          !paymentMode
        )
      ) {
        throw new Error(
          'Enter the amount received and choose Cash or QR Pay before finishing the order.'
        )
      }

      for (const entry of matching) {
        await writeRange('Orders', `P${entry.i + 1}`, [[orderTotal]])
        await writeRange('Orders', `Q${entry.i + 1}:T${entry.i + 1}`, [[status, received, paymentMode, completedAt]])
        await writeRange('Orders', `V${entry.i + 1}:X${entry.i + 1}`, [[packingQuantity, packingRate, packingCharge]])
      }

      if (GOOGLE_APPS_SCRIPT_URL) {
        appsScriptCall('refreshReports').catch(error =>
          console.warn(
            'Report snapshot refresh failed:',
            error.message
          )
        )
      }

      sendJson(res, 200, {
        ok: true,
        orderId: id,
        status,
        amountReceived: received,
        paymentMode,
        packingQuantity,
        packingRate,
        packingCharge,
        total: orderTotal,
        completedAt,
      })

      return
    }

    const staffOrderMatch = url.pathname.match(
      /^\/api\/staff\/orders\/([^/]+)$/
    )

    if (
      req.method === 'PATCH' &&
      staffOrderMatch
    ) {
      const id = decodeURIComponent(staffOrderMatch[1])
      const patch = await readJson(req)
      const values = await readTab('Orders')

      const matching = values
        .map((row, i) => ({ row, i }))
        .filter(item => item.i > 0 && item.row[0] === id)

      if (!matching.length) {
        throw Object.assign(
          new Error('Order was not found.'),
          { status: 404 }
        )
      }

      const isWebsiteOrder = String(matching[0].row[20] || 'Website').trim().toLowerCase() === 'website'
      if (isWebsiteOrder) {
        if (Object.keys(patch).some(field => field !== 'status')) {
          throw Object.assign(new Error('Website order payment and checkout totals cannot be edited here.'), { status: 403 })
        }
        const fulfillment = String(matching[0].row[4] || '').toLowerCase()
        const currentStatus = String(matching[0].row[16] || 'New')
        const allowedNext = fulfillment === 'delivery' ? ['Dispatched', 'Cancelled'] : ['Completed', 'Cancelled']
        const nextStatus = patch.status === undefined ? currentStatus : String(patch.status)
        if (!allowedNext.includes(nextStatus) && nextStatus !== currentStatus) {
          throw Object.assign(new Error(fulfillment === 'delivery' ? 'Website delivery orders can only be marked Dispatched.' : 'Website pickup orders can only be marked Completed.'), { status: 403 })
        }
        if (nextStatus !== currentStatus) {
          for (const entry of matching) {
            await writeRange('Orders', `Q${entry.i + 1}`, [[nextStatus]])
            if (nextStatus === 'Completed') await writeRange('Orders', `T${entry.i + 1}`, [[new Date().toISOString()]])
          }
        }
        sendJson(res, 200, { ok: true, orderId: id, status: nextStatus, total: Number(matching[0].row[15] || 0), paymentStatus: 'Pending' })
        return
      }

      const status =
        patch.status === undefined
          ? matching[0].row[16] || 'New'
          : String(patch.status)

      if (
        ![
          'New',
          'Confirmed',
          'Preparing',
          'Ready',
          'Completed',
          'Dispatched',
          'Cancelled',
          'Edited',
          'Too Far - Not Confirmed',
        ].includes(status)
      ) {
        throw new Error('Choose a valid order status.')
      }

      const received =
        patch.amountReceived === undefined
          ? Number(matching[0].row[17] || 0)
          : Number(patch.amountReceived)

      const paymentMode =
        patch.paymentMode === undefined
          ? String(matching[0].row[18] || '')
          : String(patch.paymentMode)

      const packingSettings = await getPackingSettings()
      const maxPackingQuantity = matching.reduce((sum, entry) => sum + Number(entry.row[12] || 0), 0)
      const packingQuantity = patch.packingQuantity === undefined
        ? Number(matching[0].row[21] || 0)
        : Number(patch.packingQuantity)
      if (!Number.isInteger(packingQuantity) || packingQuantity < 0 || packingQuantity > maxPackingQuantity) {
        throw new Error(`Packing quantity must be between 0 and ${maxPackingQuantity}.`)
      }
      const packingRate = packingSettings.pricePerProduct
      const packingCharge = packingQuantity * packingRate
      const productTotal = matching.reduce((sum, entry) => sum + Number(entry.row[14] || 0), 0)
      const orderTotal = productTotal + packingCharge

      const completedAt =
        status === 'Completed'
          ? matching[0].row[19] || new Date().toISOString()
          : ''

      if (
        !Number.isFinite(received) ||
        received < 0 ||
        received > orderTotal
      ) {
        throw new Error(
          'Amount received must be between ₹0 and the order total.'
        )
      }

      if (!['', 'Cash', 'QR Pay'].includes(paymentMode)) {
        throw new Error('Choose Cash or QR Pay as the payment mode.')
      }

      if (
        status === 'Completed' &&
        (
          patch.amountReceived === undefined ||
          patch.amountReceived === null ||
          String(patch.amountReceived).trim() === '' ||
          !paymentMode
        )
      ) {
        throw new Error(
          'Enter the amount received and choose Cash or QR Pay before finishing the order.'
        )
      }

      for (const entry of matching) {
        await writeRange('Orders', `P${entry.i + 1}`, [[orderTotal]])
        await writeRange('Orders', `Q${entry.i + 1}:T${entry.i + 1}`, [[status, received, paymentMode, completedAt]])
        await writeRange('Orders', `V${entry.i + 1}:X${entry.i + 1}`, [[packingQuantity, packingRate, packingCharge]])
      }

      if (GOOGLE_APPS_SCRIPT_URL) {
        appsScriptCall('refreshReports').catch(error =>
          console.warn(
            'Report snapshot refresh failed:',
            error.message
          )
        )
      }

      sendJson(res, 200, {
        ok: true,
        orderId: id,
        status,
        amountReceived: received,
        paymentMode,
        packingQuantity,
        packingRate,
        packingCharge,
        total: orderTotal,
        completedAt,
      })

      return
    }

    if (
      req.method === 'GET' &&
      url.pathname === '/api/admin/products'
    ) {
      sendJson(res, 200, {
        products: await readProducts(),
      })

      return
    }

    if (
      req.method === 'POST' &&
      url.pathname === '/api/admin/products'
    ) {
      const product = validateProduct(await readJson(req))
      const all = await readProducts()

      if (all.some(item => item.id === product.id)) {
        throw Object.assign(
          new Error('A product with that ID already exists.'),
          { status: 409 }
        )
      }

      const values = await readTab('Products')

      await appendRows('Products', [
        productRow(product),
      ])

      sendJson(res, 201, {
        product,
        row: values.length + 1,
      })

      return
    }

    const productMatch = url.pathname.match(
      /^\/api\/admin\/products\/([^/]+)$/
    )

    if (
      productMatch &&
      ['PUT', 'DELETE'].includes(req.method)
    ) {
      const id = decodeURIComponent(productMatch[1])
      const values = await readTab('Products')

      const index = values.findIndex(
        (row, i) => i > 0 && row[0] === id
      )

      if (index < 1) {
        throw Object.assign(
          new Error('Product was not found.'),
          { status: 404 }
        )
      }

      if (req.method === 'DELETE') {
        const existing = rowToProduct(values[index])
        existing.active = false

        await writeRange(
          'Products',
          `A${index + 1}:N${index + 1}`,
          [productRow(existing)]
        )

        sendJson(res, 200, {
          ok: true,
          archived: id,
        })

        return
      }

      const product = validateProduct(
        await readJson(req),
        rowToProduct(values[index])
      )

      product.id = id

      await writeRange(
        'Products',
        `A${index + 1}:N${index + 1}`,
        [productRow(product)]
      )

      sendJson(res, 200, { product })
      return
    }

    sendJson(res, 404, {
      error: 'API route not found.',
    })

  } catch (error) {
    const status = Number(error.status) || 400

    sendJson(res, status, {
      error: error.message || 'Request failed.',
    })
  }
})

server.listen(PORT, () => {
  console.log(
    `Palm Daddy API listening on http://localhost:${PORT}`
  )
})
