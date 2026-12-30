import { test, expect } from "@playwright/test";
import { env } from "node:process";

const user = { id: "10000000-0000-4000-8000-000000000001", name: "Alex Morgan", email: "alex@example.test" };
const teammate = { id: "10000000-0000-4000-8000-000000000002", name: "Jordan Lee", email: "jordan@example.test" };
const teamId = "20000000-0000-4000-8000-000000000001";
const projectId = "30000000-0000-4000-8000-000000000001";
const boardPath = `/teams/${teamId}/projects/${projectId}/board`;
const timestamp = "2026-09-22T10:00:00Z";
const daysAgo = (days) => new Date(Date.now() - days * 86400000).toISOString();

async function fixture(page, role = "OWNER") {
  const teams = [{ id: teamId, name: "Product engineering", role, createdAt: timestamp }];
  const projects = [{ id: projectId, teamId, name: "Developer experience", description: "A smoother path from the first commit to production.", createdAt: timestamp, updatedAt: timestamp, archivedAt: null },
    { id: "30000000-0000-4000-8000-000000000002", teamId, name: "Design system", description: "Shared foundations for a consistent product.", createdAt: timestamp, updatedAt: timestamp, archivedAt: null },
    { id: "30000000-0000-4000-8000-000000000003", teamId, name: "Previous release", createdAt: timestamp, updatedAt: timestamp, archivedAt: timestamp }];
  const members = [user, teammate].map((member, index) => ({ userId: member.id, name: member.name, email: member.email, role: index ? "MEMBER" : "OWNER", joinedAt: timestamp }));
  const tasks = [
    { title: "Polish the onboarding checklist", description: "Simplify first-run setup", status: "TODO", priority: "HIGH", assigneeId: user.id, updatedAt: daysAgo(9) },
    { title: "Improve build feedback", description: "Surface actionable errors in CI", status: "IN_PROGRESS", priority: "HIGH", assigneeId: user.id },
    { title: "Review component documentation", description: "Check accessibility examples", status: "IN_REVIEW", priority: "MEDIUM", assigneeId: teammate.id },
    { title: "Ship workspace navigation", description: "Release the updated navigation", status: "DONE", priority: "LOW", assigneeId: user.id },
    { title: "Add keyboard focus tests", description: "Cover project dialogs", status: "TODO", priority: "MEDIUM", assigneeId: null },
  ].map((task, index) => ({ ...task, id: `40000000-0000-4000-8000-00000000000${index}`, projectId, createdBy: user.id, createdAt: timestamp, updatedAt: task.updatedAt ?? daysAgo(index) }));
  const state = { teams, projects, tasks, members, fail: "", writes: [] };
  await page.route("**/auth/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.endsWith("/signup")) {
      state.signupRedirect = url.searchParams.get("redirect_to");
      return route.fulfill({ status: 200, json: { id: user.id, aud: "authenticated", role: "authenticated", email: user.email, user_metadata: { name: user.name } } });
    }
    if (url.pathname.endsWith("/token")) {
      return route.fulfill({ status: 200, json: {
        access_token: "ui-fixture-only",
        token_type: "bearer",
        expires_in: 3600,
        refresh_token: "ui-fixture-refresh-only",
        user: { id: user.id, email: user.email, email_confirmed_at: timestamp, user_metadata: { name: user.name } },
      } });
    }
    return route.fulfill({ status: 200, json: {} });
  });
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    const body = request.postDataJSON();
    if (state.fail && path.endsWith(state.fail)) return route.fulfill({ status: 503, json: { detail: "Temporarily unavailable" } });
    if (method !== "GET") state.writes.push({ path, method, body });
    let result;
    if (path.endsWith("/auth/login")) result = { user, token: "ui-fixture-only", expiresAt: new Date(Date.now() + 3600000).toISOString() };
    else if (path.endsWith("/auth/me")) result = { id: user.id };
    else if (path.endsWith("/auth/signup")) result = { ...user, email: body.email };
    else if (path.endsWith("/members")) result = members;
    else if (path.endsWith("/archive")) { result = projects.find((project) => path.includes(project.id)); result.archivedAt = body.archived ? timestamp : null; }
    else if (path.includes("/tasks")) {
      if (method === "GET") result = tasks;
      else if (method === "POST") { result = { ...tasks[0], ...body, id: "40000000-0000-4000-8000-000000000099" }; tasks.unshift(result); }
      else { result = tasks.find((task) => path.includes(task.id)); Object.assign(result, body); }
    } else if (path.endsWith("/projects")) {
      if (method === "POST") { result = { ...projects[0], ...body, id: "30000000-0000-4000-8000-000000000099" }; projects.unshift(result); }
      else result = projects;
    } else if (method === "PUT" && path.includes("/projects/")) { result = projects.find((project) => path.includes(project.id)); Object.assign(result, body); }
    else if (path.endsWith("/teams")) {
      if (method === "POST") { result = { ...teams[0], ...body, id: "20000000-0000-4000-8000-000000000099" }; teams.unshift(result); }
      else result = teams;
    } else return route.fulfill({ status: 404, json: { detail: "Unconfigured UI fixture" } });
    await route.fulfill({ status: method === "POST" ? 201 : 200, json: result });
  });
  return state;
}

async function signIn(page, path = "/login") {
  await page.goto(path);
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill("fixture password only");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

async function navigateClient(page, path) {
  await page.evaluate((destination) => { history.pushState({}, "", destination); dispatchEvent(new PopStateEvent("popstate")); }, path);
}

async function noOverflow(page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const outside = await page.locator("button, input, select, h1, h2, h3").evaluateAll((elements) => elements.filter((element) => {
    const rect = element.getBoundingClientRect();
    return rect.width && rect.height && (rect.left < -1 || rect.right > innerWidth + 1);
  }).map((element) => element.textContent || element.getAttribute("aria-label")));
  expect(outside).toEqual([]);
}

test("public landing, login default, legacy board and signed-in home", async ({ page }) => {
  await fixture(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Less chasing updates/ })).toBeVisible();
  await signIn(page);
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "4 open tasks. 1 of 5 done." })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link")).toHaveCount(2);
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(page.locator(".workspace-sidebar")).toHaveClass(/is-collapsed/);
  await expect(page.locator(".workspace-main")).toHaveCSS("margin-left", "84px");
  await page.getByRole("button", { name: "Expand sidebar" }).click();
  await expect(page.locator(".workspace-main")).toHaveCSS("margin-left", "236px");
  for (const path of ["/", "/home", "/board", "/login", "/signup"]) {
    await navigateClient(page, path);
    await expect(page).toHaveURL(/\/dashboard$/);
  }
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});

test("signup validation, password visibility and invitation return", async ({ page }) => {
  const state = await fixture(page);
  const invitation = `/invite#${"a".repeat(43)}`;
  await page.goto(invitation);
  await page.getByRole("link", { name: "Create account", exact: true }).click();
  await page.getByLabel("Full name").fill("Test User");
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill("fixture password only");
  await page.getByLabel("Confirm password", { exact: true }).fill("mismatched password");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Passwords do not match.");
  expect(state.writes).toHaveLength(0);
  await page.getByLabel("Confirm password", { exact: true }).fill("fixture password only");
  await page.getByRole("button", { name: "Show password", exact: true }).click();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide password", exact: true }).click();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Confirm your email" })).toBeVisible();
  await expect(page.getByText(user.email)).toBeVisible();
  const confirmationRedirect = new URL(state.signupRedirect);
  expect(confirmationRedirect.searchParams.get("next")).toBe(invitation);
  expect(state.writes).toHaveLength(0);
});

test("team and project creation/search lead to the correct board", async ({ page }) => {
  await fixture(page);
  await signIn(page, "/team");
  await page.getByRole("button", { name: "Create a team" }).click();
  await page.getByLabel("Team name").fill("Interface team");
  await page.getByRole("button", { name: "Create team", exact: true }).click();
  await expect(page.locator(".team-row")).toHaveCount(2);
  await page.getByRole("searchbox", { name: "Search teams" }).fill("interface");
  await expect(page.locator(".team-row")).toHaveCount(1);
  await page.getByRole("searchbox", { name: "Search teams" }).fill("");
  await page.getByRole("link", { name: "View projects for Product engineering" }).click();
  await page.locator("summary").click();
  await page.getByLabel("Project name").fill("Release planning");
  await page.getByLabel("Description (optional)").fill("A focused delivery plan");
  await page.getByRole("button", { name: "Create project", exact: true }).click();
  await expect(page.locator(".project-row")).toHaveCount(3);
  await page.getByRole("searchbox", { name: "Search projects" }).fill("shared foundations");
  await expect(page.locator(".project-row")).toHaveCount(1);
  await page.getByRole("searchbox", { name: "Search projects" }).fill("");
  await page.getByRole("link", { name: "Developer experience", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${boardPath}$`));
  await expect(page.getByRole("link", { name: "Teams & projects", exact: true })).toHaveAttribute("aria-current", "page");
});

test("board filters compose, reset, and preserve task writes", async ({ page }) => {
  const state = await fixture(page);
  await signIn(page, boardPath);
  await expect(page.locator(".task-card")).toHaveCount(5);
  await page.getByRole("searchbox", { name: "Search tasks" }).fill("FIRST-run");
  await expect(page.locator(".task-card")).toHaveCount(1);
  await page.getByRole("button", { name: "Clear task filters" }).click();
  await page.getByRole("combobox", { name: "Filter by assignee" }).selectOption("me");
  await expect(page.locator(".task-card")).toHaveCount(3);
  await page.getByRole("combobox", { name: "Filter by priority" }).selectOption("HIGH");
  await expect(page.locator(".task-card")).toHaveCount(2);
  await page.getByRole("combobox", { name: "Filter by assignee" }).selectOption("unassigned");
  await expect(page.locator(".task-card")).toHaveCount(0);
  await expect(page.getByText("No matching tasks", { exact: true })).toHaveCount(4);
  await page.getByRole("button", { name: "Clear task filters" }).click();
  const status = page.getByRole("combobox", { name: "Status for Improve build feedback", exact: true });
  await status.selectOption("IN_REVIEW");
  await expect(status).toBeFocused();
  await expect(page.getByRole("region", { name: "In Review", exact: true }).locator(".task-card")).toHaveCount(2);
  await page.getByRole("button", { name: "New task", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Check responsive layouts");
  await page.getByRole("button", { name: "Create task", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".task-card")).toHaveCount(6);
  expect(state.writes.filter((write) => write.path.includes("/tasks"))).toHaveLength(2);
});

test("member controls, archived read-only and retry states", async ({ page }) => {
  const state = await fixture(page, "MEMBER");
  await signIn(page, `/teams/${teamId}/projects`);
  await expect(page.getByRole("heading", { name: "Projects", exact: true })).toBeVisible();
  await expect(page.locator("summary")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Settings for/ })).toHaveCount(0);
  await page.getByRole("combobox", { name: "Project state" }).selectOption("archived");
  await page.getByRole("link", { name: "Previous release", exact: true }).click();
  await expect(page.getByRole("button", { name: "New task", exact: true })).toBeDisabled();
  await expect(page.getByRole("combobox", { name: /Status for/ }).first()).toBeDisabled();
  state.fail = "/tasks";
  await page.getByRole("button", { name: "Refresh board" }).click();
  await expect(page.getByRole("alert")).toHaveText("Temporarily unavailable");
  state.fail = "";
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("button", { name: "New task", exact: true })).toBeDisabled();
});

test("landing board and slider respond", async ({ page }) => {
  await fixture(page);
  await page.goto("/");
  const progress = page.getByRole("region", { name: "In Progress" });
  await page.getByRole("button", { name: "Export tasks to CSV" }).click();
  await expect(progress.getByRole("button")).toHaveCount(2);
  await expect(page.locator(".is-waiting")).toHaveCount(1);
  await page.getByRole("slider").fill("2");
  await expect(page.locator(".is-waiting")).toHaveCount(3);
});

test("dashboard signals, moves, undo and failed saves", async ({ page }) => {
  const state = await fixture(page);
  await signIn(page);
  const signals = page.locator(".dash-signal-list");
  await expect(signals.getByRole("button")).toHaveText(["1No updates in 7+ days", "2High priority", "1Waiting in review", "1Unassigned"]);
  await signals.getByRole("button", { name: /Unassigned/ }).click();
  await page.getByRole("button", { name: "Assign to me" }).click();
  await expect(signals.getByRole("button", { name: /Unassigned/ })).toHaveText("0Unassigned");
  expect(state.writes.at(-1)).toMatchObject({ method: "PUT", body: { title: "Add keyboard focus tests", description: "Cover project dialogs", assigneeId: user.id } });

  const board = page.getByRole("region", { name: "Task board" });
  await board.getByRole("button", { name: "Move “Improve build feedback” to In Review" }).click();
  await expect(board.getByRole("region", { name: "In Review" }).getByRole("listitem")).toHaveCount(2);
  expect(state.writes.at(-1)).toMatchObject({ method: "PATCH", body: { status: "IN_REVIEW" } });
  await board.getByRole("button", { name: "Undo" }).click();
  await expect(board.getByRole("region", { name: "In Progress" }).getByRole("listitem")).toHaveCount(1);
  expect(state.writes.at(-1)).toMatchObject({ method: "PATCH", body: { status: "IN_PROGRESS" } });

  state.fail = "/status";
  await board.getByRole("button", { name: "Move “Improve build feedback” to In Review" }).click();
  await expect(page.getByRole("alert")).toHaveText("Temporarily unavailable");
  await expect(board.getByRole("region", { name: "In Progress" }).getByRole("listitem")).toHaveCount(1);
  state.fail = "";

  await board.getByRole("listitem").filter({ hasText: "Improve build feedback" }).dragTo(board.getByRole("region", { name: "Done" }));
  await expect(page.getByRole("heading", { name: "3 open tasks. 2 of 5 done." })).toBeVisible();
  await page.getByRole("button", { name: "My work" }).click();
  await expect(page.getByRole("heading", { name: "2 open tasks. 2 of 4 done." })).toBeVisible();
  await page.getByRole("combobox", { name: "Project" }).selectOption({ label: "Design system" });
  await expect(page.getByRole("heading", { name: "No open tasks. 0 of 0 done." })).toBeVisible();
});

test("team card reassigns by click and drag, and keeps newer edits", async ({ page }) => {
  const state = await fixture(page);
  await signIn(page, "/team");
  const people = page.locator(".team-people > li");
  await expect(people).toHaveCount(3);
  await expect(people.nth(0)).toContainText("2 open");
  state.tasks[0].title = "Renamed by a teammate";
  await page.getByRole("button", { name: "Polish the onboarding checklist" }).click();
  await page.getByRole("button", { name: "Jordan", exact: true }).click();
  await expect(people.nth(1)).toContainText("Renamed by a teammate");
  expect(state.writes.at(-1).body).toMatchObject({ title: "Renamed by a teammate", assigneeId: teammate.id, status: "TODO" });
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(people.nth(0)).toContainText("2 open");
  await page.getByRole("button", { name: "Improve build feedback" }).dragTo(people.nth(2));
  await expect(people.nth(2)).toContainText("2 open");
  expect(state.writes.at(-1).body.assigneeId).toBeNull();
});

test("theme and sidebar choices are remembered", async ({ page }) => {
  await fixture(page);
  await signIn(page);
  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await page.reload();
  await expect(page.locator(".dashboard-shell")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".workspace-sidebar")).toHaveClass(/is-collapsed/);
});

for (const width of [1440, 1024, 390, 320]) {
  test(`responsive screens at ${width}px`, async ({ page }, testInfo) => {
    const height = width === 320 ? 568 : 900;
    await page.setViewportSize({ width, height });
    await fixture(page);
    for (const path of ["/", "/login", "/signup"]) {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      await noOverflow(page);
      await expect(page.locator(".brand svg").first()).toBeVisible();
      if (path === "/") {
        const start = await page.getByRole("link", { name: "Create your account" }).boundingBox();
        expect(start.y + start.height).toBeLessThan(height);
        await page.screenshot({ path: testInfo.outputPath("landing.png"), fullPage: true });
      }
    }
    await page.screenshot({ path: testInfo.outputPath("signup.png") });
    await signIn(page);
    await expect(page.getByRole("heading", { name: "4 open tasks. 1 of 5 done." })).toBeVisible();
    await noOverflow(page);
    await page.screenshot({ path: testInfo.outputPath("dashboard.png"), fullPage: true });
    await page.getByRole("link", { name: "Teams & projects", exact: true }).click();
    await expect(page.locator(".team-row")).toHaveCount(1);
    await noOverflow(page);
    await expect(page.locator(".team-people")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("teams.png"), fullPage: true });
    await page.getByRole("button", { name: "View members of Product engineering" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await noOverflow(page);
    await page.keyboard.press("Escape");
    await page.getByRole("link", { name: "View projects for Product engineering" }).click();
    await expect(page.locator(".project-row")).toHaveCount(2);
    await noOverflow(page);
    await page.getByRole("link", { name: "Developer experience", exact: true }).click();
    await expect(page.locator(".task-card")).toHaveCount(5);
    await noOverflow(page);
    await page.screenshot({ path: testInfo.outputPath("board.png"), fullPage: true });
    await page.getByRole("button", { name: "New task", exact: true }).click();
    await page.getByLabel("Title", { exact: true }).fill("Long".repeat(50));
    await noOverflow(page);
    await page.getByRole("button", { name: "Create task", exact: true }).click();
    await expect(page.locator(".task-card")).toHaveCount(6);
    await noOverflow(page);
  });
}

// Fills the fixture with a fuller example workspace for the picture shown beside the login form.
function fillExampleWorkspace(state) {
  const people = ["Dev Patel", "Priya Shah", "Tom Reed", "Mei Lin"].map((name, index) => ({ ...state.members[index ? 1 : 0], userId: index ? `10000000-0000-4000-8000-00000000001${index}` : user.id, name }));
  state.members.splice(0, 2, ...people);
  state.teams[0].name = "Engineering";
  state.projects[0].name = "Web app";
  state.projects[1].name = "Platform";
  const examples = [
    ["Limit repeated login attempts", 1, "HIGH", "TODO", 2, 1], ["Empty state for new teams", 2, "LOW", "TODO", 4, 0], ["Export tasks to CSV", 0, "MEDIUM", "TODO", 5, 0],
    ["Invite teammates by email", 0, "HIGH", "IN_PROGRESS", 0, 0], ["Speed up the project list", 1, "MEDIUM", "IN_PROGRESS", 1, 0], ["Move sessions to Redis", 2, "HIGH", "IN_PROGRESS", 8, 1],
    ["Keyboard shortcuts", 3, "LOW", "IN_PROGRESS", 0, 0], ["Due date reminders", 3, "MEDIUM", "IN_REVIEW", 1, 0], ["Fix duplicate notifications", 0, "HIGH", "IN_REVIEW", 0, 0],
    ["Role permissions", 0, "HIGH", "DONE", 1, 1], ["Archive old projects", 1, "LOW", "DONE", 3, 0], ["Password reset", 2, "MEDIUM", "DONE", 4, 1],
  ];
  state.tasks.splice(0, state.tasks.length, ...examples.map(([title, person, priority, status, days, project], index) => ({
    id: `40000000-0000-4000-8000-0000000001${String(index).padStart(2, "0")}`, title, description: null, priority, status, assigneeId: people[person].userId,
    projectId: state.projects[project].id, createdBy: user.id, createdAt: daysAgo(20), updatedAt: daysAgo(days),
  })));
}

test("capture the example workspace picture", async ({ page }) => {
  test.skip(env.CAPTURE_PREVIEW !== "1", "Runs only when CAPTURE_PREVIEW=1");
  user.name = "Dev Patel";
  fillExampleWorkspace(await fixture(page));
  await signIn(page);
  await expect(page.getByRole("heading", { name: "9 open tasks. 3 of 12 done." })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
  await page.screenshot({ path: "public/workspace-preview.png" });
});
