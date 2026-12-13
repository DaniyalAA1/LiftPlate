// Talks to the university's NetNutrition site. The site remembers each visitor with
// cookies and expects requests in the order a person would click, so one session
// carries its cookies along and makes its requests one at a time.

const BASE_URL = 'https://eatsmart.housing.illinois.edu/NetNutrition/46'
const MAX_REDIRECTS = 5
const PAUSE_BETWEEN_REQUESTS_MS = 100

type Panel = { id: string; html: string }

function pause(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

export class NetNutritionSession {
  private cookies = new Map<string, string>()

  private rememberCookies(response: Response): void {
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(';')
      const separator = pair.indexOf('=')
      this.cookies.set(pair.slice(0, separator), pair.slice(separator + 1))
    }
  }

  /** The headers every request needs. */
  private baseHeaders(): Record<string, string> {
    return {
      // The site fails with a "start-up error" when a request names no language,
      // which browsers always do and Node does not.
      'Accept-Language': 'en-US',
      Cookie: [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; '),
    }
  }

  /** Opens the home page, which starts the session. Returns the page's HTML. */
  async open(): Promise<string> {
    let url = BASE_URL
    // The site answers the first visit with a redirect that sets its cookies, so
    // follow redirects by hand to keep the cookies from each step.
    for (let attempt = 0; attempt <= MAX_REDIRECTS; attempt++) {
      const response = await fetch(url, { redirect: 'manual', headers: this.baseHeaders() })
      this.rememberCookies(response)
      const location = response.headers.get('location')
      if (response.status >= 300 && response.status < 400 && location) {
        url = new URL(location, url).toString()
        continue
      }
      if (!response.ok) {
        throw new Error(`NetNutrition home page answered with status ${response.status}`)
      }
      return response.text()
    }
    throw new Error('NetNutrition kept redirecting and never showed its home page')
  }

  private async post(path: string, form: Record<string, string>): Promise<Response> {
    await pause(PAUSE_BETWEEN_REQUESTS_MS)
    const response = await fetch(`${BASE_URL}/${path}`, {
      method: 'POST',
      headers: {
        ...this.baseHeaders(),
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-Requested-With': 'XMLHttpRequest',
        Referer: BASE_URL,
      },
      body: new URLSearchParams(form),
    })
    this.rememberCookies(response)
    if (!response.ok) {
      throw new Error(`NetNutrition ${path} answered with status ${response.status}`)
    }
    return response
  }

  private async postForPanel(
    path: string,
    form: Record<string, string>,
    panelId: string,
  ): Promise<string> {
    const response = await this.post(path, form)
    const body = (await response.json()) as { panels?: Panel[] }
    const panel = body.panels?.find((candidate) => candidate.id === panelId)
    if (!panel) {
      throw new Error(`NetNutrition ${path} did not include its ${panelId}`)
    }
    return panel.html
  }

  /** Selects a station. Returns the HTML listing its menus by day and meal. */
  selectStation(unitId: number): Promise<string> {
    return this.postForPanel('Unit/SelectUnitFromSideBar', { unitOid: String(unitId) }, 'menuPanel')
  }

  /** Selects one menu. Returns the HTML listing its items. */
  selectMenu(menuId: number): Promise<string> {
    return this.postForPanel('Menu/SelectMenu', { menuOid: String(menuId) }, 'itemPanel')
  }

  /** Returns the HTML of one item's nutrition label. */
  async nutritionLabel(itemId: number): Promise<string> {
    const response = await this.post('NutritionDetail/ShowItemNutritionLabel', {
      detailOid: String(itemId),
    })
    return response.text()
  }
}
