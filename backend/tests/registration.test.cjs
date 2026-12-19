const assert = require("node:assert/strict");
const { test } = require("node:test");
const { mkdtempSync, rmSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

test("registration keeps a private full name through email verification", async () => {
  const directory = mkdtempSync(path.join(__dirname, "../prisma/registration-test-"));
  process.env.DATABASE_URL = `file:./${path.basename(directory)}/test.db`;
  process.env.EMAIL_DELIVERY_MODE = "preview";
  let server;
  let prisma;
  try {
    writeFileSync(path.join(directory, "test.db"), "");
    execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"]);
    const { app } = require("../dist/src/app");
    prisma = require("../dist/src/lib/prisma").prisma;
    const { signToken } = require("../dist/src/utils/jwt");
    server = await new Promise(resolve => {
      const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
    });
    const base = `http://127.0.0.1:${server.address().port}/api`;
    const post = (route, body) => fetch(base + route, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const email = "signup@example.com";
    const register = fullName => post("/auth/register", {
      email, username: "gamefan", password: "Example123!", fullName,
    });
    for (const invalid of [undefined, "   ", "a".repeat(101)]) {
      assert.equal((await register(invalid)).status, 400);
    }
    assert.equal(await prisma.pendingRegistration.count(), 0);
    const byEmail = { where: { email } };
    for (const valid of ["Ý", "a".repeat(100)]) {
      assert.equal((await register(valid)).status, 202);
      assert.equal((await prisma.pendingRegistration.findUnique(byEmail)).fullName, valid);
    }
    const fullName = "Nguyễn Thị Ánh";
    const retry = await register(`  ${fullName}  `);
    assert.equal(retry.status, 202);
    const { verificationPreviewCode: code } = await retry.json();
    assert.match(code, /^\d{6}$/);
    const wrongCode = code === "000000" ? "000001" : "000000";
    assert.equal((await post("/auth/verify-email", { email, code: wrongCode })).status, 400);
    const pending = await prisma.pendingRegistration.findUnique(byEmail);
    assert.equal(pending.verificationAttempts, 1);
    assert.equal(pending.fullName, fullName);
    assert.equal(await prisma.user.findUnique(byEmail), null);
    assert.equal((await post("/auth/verify-email", { email, code })).status, 200);
    assert.equal(await prisma.pendingRegistration.findUnique(byEmail), null);
    const customer = await prisma.user.findUnique(byEmail);
    assert.equal(customer.username, "gamefan");
    assert.equal(customer.fullName, fullName);

    const admin = await prisma.user.create({
      data: { email: "admin@example.com", role: "ADMIN", username: "admin", password: "unused" },
    });
    const users = ({ id, role, email, username }, suffix = "", method = "GET") => {
      const token = signToken({ userId: id, role, email, username });
      return fetch(base + "/admin/users" + suffix, { method, headers: { Authorization: `Bearer ${token}` } });
    };
    assert.equal((await users(customer)).status, 403);
    const response = await (await users(admin)).json();
    assert.equal(response.users.find(user => user.id === customer.id).fullName, fullName);
    assert.equal(response.users.find(user => user.id === admin.id).fullName, null);
    assert.equal((await users(admin, `/${customer.id}`, "DELETE")).status, 200);
    assert.equal((await prisma.user.findUnique(byEmail)).fullName, null);
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    if (prisma) await prisma.$disconnect();
    rmSync(directory, { recursive: true, force: true });
  }
});
