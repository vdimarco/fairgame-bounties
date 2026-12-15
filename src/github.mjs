// Small GitHub REST client. Public data only.
// Search allows about 30 calls a minute; the core API allows 5,000 an hour with a token.

const API = "https://api.github.com";

export function makeGithub({ token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN, fetchImpl = fetch, log = () => {} } = {}) {
  let calls = 0;

  async function get(path, { accept = "application/vnd.github+json" } = {}) {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      calls += 1;
      const res = await fetchImpl(API + path, {
        headers: {
          accept,
          "user-agent": "fairgame-bounties",
          "x-github-api-version": "2022-11-28",
          ...(token ? { authorization: "Bearer " + token } : {}),
        },
      });
      const limited = res.status === 429 || (res.status === 403 && (res.headers.get("x-ratelimit-remaining") === "0" || res.headers.get("retry-after")));
      if (res.status === 403 && !limited) return null; // blocked or private repo
      if (limited) {
        const reset = Number(res.headers.get("x-ratelimit-reset")) * 1000;
        const retryAfter = Number(res.headers.get("retry-after")) * 1000;
        const wait = Math.min(65_000, Math.max(1_000, retryAfter || (reset ? reset - Date.now() + 1_000 : 10_000)));
        log(`GitHub rate limit on ${path.split("?")[0]}, waiting ${Math.round(wait / 1000)}s`);
        await new Promise((r) => setTimeout(r, wait));
        continue;
      }
      if ([404, 410, 422, 451].includes(res.status)) return null; // gone, blocked, or not searchable
      if (!res.ok) throw new Error(`GitHub ${res.status} on ${path.split("?")[0]}`);
      return res.json();
    }
    throw new Error(`GitHub kept refusing ${path.split("?")[0]}`);
  }

  return {
    get,
    calls: () => calls,
    searchIssues: (q, page = 1, perPage = 100) =>
      get(`/search/issues?q=${encodeURIComponent(q)}&sort=updated&order=desc&per_page=${perPage}&page=${page}`),
    repo: (fullName) => get(`/repos/${fullName}`),
    // Several repos in one search call. Includes forks. Missing repos are simply absent.
    searchRepos: (names) =>
      get(`/search/repositories?q=${encodeURIComponent(names.map((n) => "repo:" + n).join(" ") + " fork:true")}&per_page=100`),
    comments: (fullName, number) => get(`/repos/${fullName}/issues/${number}/comments?per_page=100`),
    timeline: (fullName, number) => get(`/repos/${fullName}/issues/${number}/timeline?per_page=100`),
    timelinePage: (fullName, number, page = 1) => get(`/repos/${fullName}/issues/${number}/timeline?per_page=100&page=${page}`),
  };
}

export function repoOfIssue(issue) {
  const m = String(issue?.repository_url || "").match(/\/repos\/([^/]+\/[^/]+)$/);
  return m ? m[1] : "";
}
