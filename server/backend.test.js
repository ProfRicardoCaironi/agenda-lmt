import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import net from "node:net";
import { after, before, test } from "node:test";

const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "sesi-backend-"));
let serverProcess;
let baseUrl;
let adminCookie;
let staffCookie;
let serverEnvironment;
let port;
let testDatabasePath;

async function freePort() {
  const socket = net.createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const { port } = socket.address();
  await new Promise((resolve, reject) =>
    socket.close((error) => (error ? reject(error) : resolve())),
  );
  return port;
}

async function createSmtpServer() {
  const messages = [];
  const server = net.createServer((socket) => {
    let input = "";
    let readingMessage = false;
    let message = [];
    socket.write("220 localhost ESMTP\r\n");

    socket.on("data", (chunk) => {
      input += chunk.toString();
      let lineEnd = input.indexOf("\r\n");
      while (lineEnd !== -1) {
        const line = input.slice(0, lineEnd);
        input = input.slice(lineEnd + 2);
        if (readingMessage) {
          if (line === ".") {
            messages.push(message.join("\n"));
            message = [];
            readingMessage = false;
            socket.write("250 Message accepted\r\n");
          } else {
            message.push(line);
          }
        } else if (/^(EHLO|HELO)\s/i.test(line)) {
          socket.write("250-localhost\r\n250 8BITMIME\r\n");
        } else if (/^(MAIL FROM|RCPT TO):/i.test(line)) {
          socket.write("250 OK\r\n");
        } else if (line.toUpperCase() === "DATA") {
          readingMessage = true;
          socket.write("354 End data with <CR><LF>.<CR><LF>\r\n");
        } else if (line.toUpperCase() === "QUIT") {
          socket.write("221 Bye\r\n");
          socket.end();
        } else {
          socket.write("250 OK\r\n");
        }
        lineEnd = input.indexOf("\r\n");
      }
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return { server, messages, port: server.address().port };
}

async function api(pathname, { method = "GET", body, cookie } = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(method !== "GET" ? { "X-Requested-With": "XMLHttpRequest" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = response.status === 204 ? null : await response.json();
  return { response, result };
}

async function waitForServer() {
  const timeout = Date.now() + 10_000;
  while (Date.now() < timeout) {
    if (serverProcess.exitCode !== null) {
      throw new Error("Backend process exited before becoming ready.");
    }
    try {
      const response = await fetch(`${baseUrl}/api/setup/status`);
      if (response.ok) return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error("Backend server did not become ready in time.");
}

before(async () => {
  port = await freePort();
  baseUrl = `http://127.0.0.1:${port}`;
  serverEnvironment = {
    ...process.env,
    NODE_ENV: "test",
    TZ: "UTC",
    PORT: String(port),
    DATABASE_PATH: path.join(temporaryDirectory, "test.sqlite"),
    SMTP_HOST: "",
    SMTP_PORT: "",
    SMTP_USER: "",
    SMTP_PASSWORD: "",
    SMTP_FROM: "",
    EXPOSE_PASSWORD_RESET_CODE: "true",
    BOOTSTRAP_ADMIN_RF: "1234567",
    BOOTSTRAP_ADMIN_RM: "",
    BOOTSTRAP_ADMIN_NAME: "Administração de teste",
    BOOTSTRAP_ADMIN_EMAIL: "admin@senaisp.edu.br",
    BOOTSTRAP_ADMIN_PASSWORD: "AdminSenha#2026",
    BOOTSTRAP_ADMIN_ROLE: "Diretoria",
    DEV_ADMIN_RF: "4201",
    DEV_ADMIN_RM: "",
  };
  testDatabasePath = serverEnvironment.DATABASE_PATH;
  await startServer();
});

async function startServer() {
  serverProcess = spawn(process.execPath, ["server/index.js"], {
    cwd: path.resolve("."),
    stdio: "ignore",
    env: serverEnvironment,
  });
  await waitForServer();
}

async function waitForBackup() {
  const backupDirectory = path.join(path.dirname(testDatabasePath), "backups");
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const files = await fs.promises.readdir(backupDirectory).catch(() => []);
    const backup = files.find((file) => /^sesi-.*\.db$/.test(file));
    if (backup) return path.join(backupDirectory, backup);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("SQLite backup was not created in time.");
}

after(async () => {
  if (serverProcess && serverProcess.exitCode === null) {
    serverProcess.kill("SIGTERM");
    await once(serverProcess, "exit");
  }
  fs.rmSync(temporaryDirectory, { recursive: true, force: true });
});

test("authenticates, enforces admin permissions and persists lending workflows", async () => {
  const health = await api("/api/health");
  assert.equal(health.response.status, 200);
  assert.deepEqual(health.result, { status: "ok" });
  const missingRoute = await api("/api/not-a-real-endpoint");
  assert.equal(missingRoute.response.status, 404);
  assert.equal(missingRoute.result.error, "Rota da API não encontrada.");

  const backupPath = await waitForBackup();
  const backupDatabase = new Database(backupPath, { readonly: true });
  assert.equal(
    backupDatabase.prepare("SELECT EXISTS(SELECT 1 FROM users WHERE rf = '1234567') AS value").get().value,
    1,
  );
  backupDatabase.close();

  const unauthenticated = await api("/api/devices");
  assert.equal(unauthenticated.response.status, 401);

  const rfRegistration = await api("/api/auth/register", {
    method: "POST",
    body: {
      nome: "Funcionário com RF",
      rf: "1212121",
      email: "rf@senaisp.edu.br",
      funcao: "Professor(a)",
      password: "SenhaRegistroRF#2026",
    },
  });
  assert.equal(rfRegistration.response.status, 201);
  const rfLogin = await api("/api/auth/login", {
    method: "POST",
    body: { rf: "1212121", password: "SenhaRegistroRF#2026" },
  });
  assert.equal(rfLogin.response.status, 200);
  assert.equal(rfLogin.result.user.rf, "1212121");

  const adminRoleRequest = await api("/api/auth/register", {
    method: "POST",
    body: {
      nome: "Solicitante de diretoria",
      rm: "7654321",
      email: "user-admin@senaisp.edu.br",
      funcao: "Diretoria",
      password: "SenhaDiretoria#2026",
    },
  });
  assert.equal(adminRoleRequest.response.status, 201);
  assert.match(adminRoleRequest.result.message, /já pode entrar/);

  const pendingUserLogin = await api("/api/auth/login", {
    method: "POST",
    body: { rm: "7654321", password: "SenhaDiretoria#2026" },
  });
  assert.equal(pendingUserLogin.response.status, 200);
  assert.equal(pendingUserLogin.result.user.funcao, "Diretoria");
  assert.equal(pendingUserLogin.result.user.adminApprovalPending, true);
  const pendingUserCookie = pendingUserLogin.response.headers.get("set-cookie").split(";")[0];
  const pendingAdminAttempt = await api("/api/admin/users", { cookie: pendingUserCookie });
  assert.equal(pendingAdminAttempt.response.status, 403);

  const validRegistration = {
    nome: "Usuário de teste",
    rf: "1111111",
    email: "usuario@senaisp.edu.br",
    funcao: "Professor(a)",
    password: "SenhaUsuario#2026",
  };
  for (const invalidRegistration of [
    { ...validRegistration, rf: "123456" },
    { ...validRegistration, email: "usuario@example.com" },
    { ...validRegistration, password: "senha123" },
  ]) {
    const invalidResponse = await api("/api/auth/register", {
      method: "POST",
      body: invalidRegistration,
    });
    assert.equal(invalidResponse.response.status, 400);
    assert.match(invalidResponse.result.error, /registro funcional/i);
  }

  const validPublicRegistration = await api("/api/auth/register", {
    method: "POST",
    body: validRegistration,
  });
  assert.equal(validPublicRegistration.response.status, 201);
  const publicUserLogin = await api("/api/auth/login", {
    method: "POST",
    body: { rf: "1111111", password: validRegistration.password },
  });
  assert.equal(publicUserLogin.response.status, 200);
  assert.equal(publicUserLogin.result.user.rf, "1111111");
  assert.equal(publicUserLogin.result.user.funcao, "Professor(a)");
  const publicUserCookie = publicUserLogin.response.headers.get("set-cookie").split(";")[0];

  const adminLogin = await api("/api/auth/login", {
    method: "POST",
    body: { rm: "1234567", password: "AdminSenha#2026" },
  });
  assert.equal(adminLogin.response.status, 200);
  adminCookie = adminLogin.response.headers.get("set-cookie").split(";")[0];

  const rfAdminUser = await api("/api/admin/users", {
    method: "POST",
    cookie: adminCookie,
    body: {
      nome: "Conta criada com RF",
      rf: "4545454",
      email: "conta-rf@senaisp.edu.br",
      funcao: "Professor(a)",
      password: "SenhaContaRF#2026",
    },
  });
  assert.equal(rfAdminUser.response.status, 201);

  const pendingUsers = await api("/api/admin/users", { cookie: adminCookie });
  assert.ok(pendingUsers.result.users.some((user) => user.rf === "4545454"));
  const directorRequest = pendingUsers.result.users.find((user) => user.registro === "7654321");
  assert.equal(directorRequest.requestedRole, "Diretoria");
  const roleApproval = await api(`/api/admin/users/${directorRequest.id}/admin-role`, {
    method: "PUT",
    cookie: adminCookie,
    body: { approve: true },
  });
  assert.equal(roleApproval.response.status, 200);
  const approvedAdminAttempt = await api("/api/admin/users", { cookie: pendingUserCookie });
  assert.equal(approvedAdminAttempt.response.status, 200);

  const invalidDevice = await api("/api/admin/devices", {
    method: "POST",
    cookie: adminCookie,
    body: {
      name: "Notebook inválido",
      type: "Notebook",
      brand: "Teste",
      total: true,
      location: "LMT",
    },
  });
  assert.equal(invalidDevice.response.status, 400);
  const createdDevice = await api("/api/admin/devices", {
    method: "POST",
    cookie: adminCookie,
    body: {
      name: "Notebook de teste",
      type: "Notebook",
      brand: "Teste",
      total: 1,
      location: "LMT",
    },
  });
  assert.equal(createdDevice.response.status, 201);
  const listedDevices = await api("/api/devices", { cookie: adminCookie });
  assert.ok(listedDevices.result.devices.some((device) => device.id === createdDevice.result.id));
  const roomsWithNewDevice = await api("/api/rooms", { cookie: adminCookie });
  assert.ok(roomsWithNewDevice.result.rooms
    .find((room) => room.name === "LMT")
    .devices.some((device) => device.includes("Notebook de teste")));
  const invalidDeviceUpdate = await api(`/api/admin/devices/${createdDevice.result.id}`, {
    method: "PUT",
    cookie: adminCookie,
    body: {
      name: "Notebook de teste",
      type: "Notebook",
      brand: "Teste",
      total: 0,
      location: "LMT",
    },
  });
  assert.equal(invalidDeviceUpdate.response.status, 400);

  const secretaryRequest = await api("/api/auth/register", {
    method: "POST",
    body: {
      nome: "Solicitante de secretaria",
      rm: "6543210",
      email: "solicitante@senaisp.edu.br",
      funcao: "Secretaria",
      password: "SenhaSecretaria#2026",
    },
  });
  assert.equal(secretaryRequest.response.status, 201);
  const secretaryLogin = await api("/api/auth/login", {
    method: "POST",
    body: { rm: "6543210", password: "SenhaSecretaria#2026" },
  });
  assert.equal(secretaryLogin.response.status, 200);
  assert.equal(secretaryLogin.result.user.adminApprovalPending, true);
  const pendingUsersAfterSecretaryRequest = await api("/api/admin/users", {
    cookie: adminCookie,
  });
  const secretaryUser = pendingUsersAfterSecretaryRequest.result.users.find(
    (user) => user.registro === "6543210",
  );
  const declinedRoleRequest = await api(
    `/api/admin/users/${secretaryUser.id}/admin-role`,
    {
      method: "PUT",
      cookie: adminCookie,
      body: { approve: false },
    },
  );
  assert.equal(declinedRoleRequest.response.status, 200);
  const declinedUserLogin = await api("/api/auth/login", {
    method: "POST",
    body: { rm: "6543210", password: "SenhaSecretaria#2026" },
  });
  assert.equal(declinedUserLogin.result.user.funcao, "Outro");
  assert.equal(declinedUserLogin.result.user.adminApprovalPending, false);

  const createStaff = await api("/api/admin/users", {
    method: "POST",
    cookie: adminCookie,
    body: {
      nome: "Funcionário teste",
      rm: "2222222",
      email: "staff@senaisp.edu.br",
      funcao: "Professor(a)",
      password: "SenhaFuncionario#2026",
    },
  });
  assert.equal(createStaff.response.status, 201);

  const testDatabase = new Database(testDatabasePath);
  testDatabase.prepare("UPDATE users SET password_updated_at = NULL WHERE rf = ?").run("2222222");
  testDatabase.close();
  const legacyPasswordLogin = await api("/api/auth/login", {
    method: "POST",
    body: { rm: "2222222", password: "SenhaFuncionario#2026" },
  });
  assert.equal(legacyPasswordLogin.response.status, 428);
  const legacyPasswordUpdate = await api("/api/auth/change-password", {
    method: "POST",
    body: {
      rm: "2222222",
      currentPassword: "SenhaFuncionario#2026",
      newPassword: "SenhaLegadaAtualizada#2026",
    },
  });
  assert.equal(legacyPasswordUpdate.response.status, 200);
  assert.match(legacyPasswordUpdate.response.headers.get("set-cookie") || "", /sesi_session=;/);

  const createDigitalStudiesAdvisor = await api("/api/admin/users", {
    method: "POST",
    cookie: adminCookie,
    body: {
      nome: "Orientador de Educação Digital",
      rm: "3333333",
      email: "orientador@senaisp.edu.br",
      funcao: "Orientador de Educação Digital",
      password: "SenhaOrientador#2026",
    },
  });
  assert.equal(createDigitalStudiesAdvisor.response.status, 201);
  const advisorLogin = await api("/api/auth/login", {
    method: "POST",
    body: { rm: "3333333", password: "SenhaOrientador#2026" },
  });
  assert.equal(advisorLogin.response.status, 200);
  const advisorCookie = advisorLogin.response.headers.get("set-cookie").split(";")[0];
  const advisorAdminUsers = await api("/api/admin/users", { cookie: advisorCookie });
  assert.equal(advisorAdminUsers.response.status, 200);

  const invalidAdminAccount = await api("/api/admin/users", {
    method: "POST",
    cookie: adminCookie,
    body: {
      nome: "Conta inválida",
      rm: "INVALID",
      email: "invalido@example.com",
      funcao: "Professor(a)",
      password: "senha-invalida",
    },
  });
  assert.equal(invalidAdminAccount.response.status, 400);

  const staffLogin = await api("/api/auth/login", {
    method: "POST",
    body: { rm: "2222222", password: "SenhaLegadaAtualizada#2026" },
  });
  assert.equal(staffLogin.response.status, 200);
  staffCookie = staffLogin.response.headers.get("set-cookie").split(";")[0];

  const invalidProfilePhoto = await api("/api/auth/profile", {
    method: "PUT",
    cookie: staffCookie,
    body: { nome: "Funcionário teste", foto: "data:image/svg+xml;base64,PHN2Zz4=" },
  });
  assert.equal(invalidProfilePhoto.response.status, 400);

  const forbiddenProfileField = await api("/api/auth/profile", {
    method: "PUT",
    cookie: staffCookie,
    body: {
      nome: "Funcionário teste",
      foto: null,
      email: "alterado@senaisp.edu.br",
    },
  });
  assert.equal(forbiddenProfileField.response.status, 400);

  const maxProfilePhotoBytes = Buffer.alloc(180 * 1024);
  maxProfilePhotoBytes.set([0xff, 0xd8, 0xff]);
  const maxProfilePhoto = `data:image/jpeg;base64,${maxProfilePhotoBytes.toString("base64")}`;
  const maxProfilePhotoUpdate = await api("/api/auth/profile", {
    method: "PUT",
    cookie: staffCookie,
    body: { nome: "Funcionário teste", foto: maxProfilePhoto },
  });
  assert.equal(maxProfilePhotoUpdate.response.status, 200);

  const oversizedProfilePhotoBytes = Buffer.alloc(180 * 1024 + 1);
  oversizedProfilePhotoBytes.set([0xff, 0xd8, 0xff]);
  const oversizedProfilePhoto = `data:image/jpeg;base64,${oversizedProfilePhotoBytes.toString("base64")}`;
  const oversizedProfilePhotoUpdate = await api("/api/auth/profile", {
    method: "PUT",
    cookie: staffCookie,
    body: { nome: "Funcionário teste", foto: oversizedProfilePhoto },
  });
  assert.equal(oversizedProfilePhotoUpdate.response.status, 400);

  const profilePhoto = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64")}`;
  const profileUpdate = await api("/api/auth/profile", {
    method: "PUT",
    cookie: staffCookie,
    body: { nome: "Funcionário atualizado", foto: profilePhoto },
  });
  assert.equal(profileUpdate.response.status, 200);
  assert.equal(profileUpdate.result.user.nome, "Funcionário atualizado");
  assert.equal(profileUpdate.result.user.email, "staff@senaisp.edu.br");
  assert.equal(profileUpdate.result.user.foto, profilePhoto);

  const nameOnlyProfileUpdate = await api("/api/auth/profile", {
    method: "PUT",
    cookie: staffCookie,
    body: { nome: "Funcionário somente nome" },
  });
  assert.equal(nameOnlyProfileUpdate.response.status, 200);
  assert.equal(nameOnlyProfileUpdate.result.user.nome, "Funcionário somente nome");
  assert.equal(nameOnlyProfileUpdate.result.user.foto, profilePhoto);

  const photoOnlyProfileUpdate = await api("/api/auth/profile", {
    method: "PUT",
    cookie: staffCookie,
    body: { foto: null },
  });
  assert.equal(photoOnlyProfileUpdate.response.status, 200);
  assert.equal(photoOnlyProfileUpdate.result.user.nome, "Funcionário somente nome");
  assert.equal(photoOnlyProfileUpdate.result.user.foto, null);

  const updatedProfile = await api("/api/auth/me", { cookie: staffCookie });
  assert.equal(updatedProfile.result.user.foto, null);

  const rejectedPasswordChange = await api("/api/auth/change-password", {
    method: "POST",
    body: { rm: "2222222", currentPassword: "senha-incorreta", newPassword: "OutraSenha#2026" },
  });
  assert.equal(rejectedPasswordChange.response.status, 400);

  const rejectedInvalidPassword = await api("/api/auth/change-password", {
    method: "POST",
    body: { rm: "2222222", currentPassword: "SenhaLegadaAtualizada#2026", newPassword: "senha123" },
  });
  assert.equal(rejectedInvalidPassword.response.status, 400);

  const passwordChange = await api("/api/auth/change-password", {
    method: "POST",
    body: { rf: "2222222", currentPassword: "SenhaLegadaAtualizada#2026", newPassword: "OutraSenha#2026" },
  });
  assert.equal(passwordChange.response.status, 200);
  const invalidatedSession = await api("/api/devices", { cookie: staffCookie });
  assert.equal(invalidatedSession.response.status, 401);
  const oldPasswordLogin = await api("/api/auth/login", {
    method: "POST",
    body: { rm: "2222222", password: "SenhaLegadaAtualizada#2026" },
  });
  assert.equal(oldPasswordLogin.response.status, 401);
  const newPasswordLogin = await api("/api/auth/login", {
    method: "POST",
    body: { rm: "2222222", password: "OutraSenha#2026" },
  });
  assert.equal(newPasswordLogin.response.status, 200);
  staffCookie = newPasswordLogin.response.headers.get("set-cookie").split(";")[0];

  const passwordResetRequest = await api("/api/auth/password-reset/request", {
    method: "POST",
    body: { rf: "2222222" },
  });
  assert.equal(passwordResetRequest.response.status, 200);
  assert.ok(passwordResetRequest.result.resetCode);
  const invalidResetCode = await api("/api/auth/password-reset/confirm", {
    method: "POST",
    body: {
      rm: "2222222",
      code: "000000",
      newPassword: "SenhaRecuperada#2026",
    },
  });
  assert.equal(invalidResetCode.response.status, 400);
  const passwordReset = await api("/api/auth/password-reset/confirm", {
    method: "POST",
    body: {
      rf: "2222222",
      code: passwordResetRequest.result.resetCode,
      newPassword: "SenhaRecuperada#2026",
    },
  });
  assert.equal(passwordReset.response.status, 200);
  const resetInvalidatedSession = await api("/api/devices", { cookie: staffCookie });
  assert.equal(resetInvalidatedSession.response.status, 401);
  const resetPasswordLogin = await api("/api/auth/login", {
    method: "POST",
    body: { rm: "2222222", password: "SenhaRecuperada#2026" },
  });
  assert.equal(resetPasswordLogin.response.status, 200);
  staffCookie = resetPasswordLogin.response.headers.get("set-cookie").split(";")[0];

  const forbiddenAdminAction = await api("/api/admin/devices", {
    method: "POST",
    cookie: staffCookie,
    body: {
      name: "Notebook não autorizado",
      type: "Notebook",
      brand: "Teste",
      total: 1,
      location: "Lab. 01",
    },
  });
  assert.equal(forbiddenAdminAction.response.status, 403);

  const rooms = await api("/api/rooms", { cookie: staffCookie });
  assert.ok(rooms.result.rooms.some((room) => room.name === "LMT" && room.kind === "Acervo"));
  assert.ok(rooms.result.rooms.some((room) => room.name === "Maker" && room.kind === "Acervo"));
  assert.ok(rooms.result.rooms.filter((room) => room.kind !== "Acervo")
    .every((room) => room.kind === "Sala de aula"));
  const classrooms = rooms.result.rooms.filter((room) => room.kind === "Sala de aula");
  assert.equal(classrooms.length, 18);
  assert.equal(classrooms.filter((room) => room.block === "A").length, 3);
  assert.equal(classrooms.filter((room) => room.block === "B").length, 3);
  assert.equal(classrooms.filter((room) => room.block === "C").length, 2);
  assert.equal(classrooms.filter((room) => room.block === "D").length, 10);
  const salaAulaId = classrooms.find((room) => room.id === "lab-04").id;

  const fullBlockRoomCreation = await api("/api/admin/rooms", {
    method: "POST",
    cookie: adminCookie,
    body: { name: "Sala extra", kind: "Sala de aula", block: "A" },
  });
  assert.equal(fullBlockRoomCreation.response.status, 409);

  const fullBlockMove = await api("/api/admin/rooms/lab-01", {
    method: "PUT",
    cookie: adminCookie,
    body: {
      name: "Sala 01 - Bloco A",
      kind: "Sala de aula",
      block: "B",
    },
  });
  assert.equal(fullBlockMove.response.status, 409);

  const invalidRoomKind = await api("/api/admin/rooms", {
    method: "POST",
    cookie: adminCookie,
    body: { name: "Espaço não permitido", kind: "Espaço comum", block: "A" },
  });
  assert.equal(invalidRoomKind.response.status, 400);

  const pastDueRequest = await api("/api/loans", {
    method: "POST",
    cookie: staffCookie,
    body: {
      deviceId: 1,
      responsible: "Funcionário teste",
      qty: 1,
      roomId: salaAulaId,
      returnAt: new Date(Date.now() - 60 * 1000).toISOString(),
    },
  });
  assert.equal(pastDueRequest.response.status, 400);

  const invalidCalendarDate = await api("/api/loans", {
    method: "POST",
    cookie: staffCookie,
    body: {
      deviceId: 1,
      responsible: "Funcionário teste",
      qty: 1,
      roomId: salaAulaId,
      returnAt: "2027-02-30T12:00:00.000Z",
    },
  });
  assert.equal(invalidCalendarDate.response.status, 400);

  const invalidBooleanLoanData = await api("/api/loans", {
    method: "POST",
    cookie: staffCookie,
    body: {
      deviceId: true,
      responsible: "Funcionário teste",
      qty: true,
      roomId: salaAulaId,
      returnAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    },
  });
  assert.equal(invalidBooleanLoanData.response.status, 400);

  const requestedReturnAt = new Date(Date.now() + 60 * 60 * 1000);
  const loanRequest = await api("/api/loans", {
    method: "POST",
    cookie: staffCookie,
    body: {
      deviceId: 1,
      responsible: "Funcionário teste",
      qty: 2,
      roomId: salaAulaId,
      returnAt: requestedReturnAt.toISOString(),
    },
  });
  assert.equal(loanRequest.response.status, 201);

  const privateRoomMap = await api("/api/rooms", { cookie: publicUserCookie });
  const occupiedPrivateRoom = privateRoomMap.result.rooms.find((room) => room.id === salaAulaId);
  assert.equal(occupiedPrivateRoom.isOccupied, true);
  assert.deepEqual(occupiedPrivateRoom.loans, []);
  assert.deepEqual(occupiedPrivateRoom.devices, ["Em uso"]);
  const ownerRoomMap = await api("/api/rooms", { cookie: staffCookie });
  const occupiedOwnerRoom = ownerRoomMap.result.rooms.find((room) => room.id === salaAulaId);
  assert.equal(occupiedOwnerRoom.isOccupied, true);
  assert.equal(occupiedOwnerRoom.loans.length, 1);

  const privateLoans = await api("/api/loans", { cookie: publicUserCookie });
  assert.equal(
    privateLoans.result.loans.some((loan) => loan.id === loanRequest.result.id),
    false,
  );
  const privateRecentLoans = await api("/api/loans/recent", { cookie: publicUserCookie });
  assert.equal(privateRecentLoans.response.status, 200);
  assert.equal(
    privateRecentLoans.result.loans.some((loan) => loan.id === loanRequest.result.id),
    false,
  );
  const privateReminders = await api("/api/notifications", { cookie: publicUserCookie });
  assert.deepEqual(privateReminders.result.reminders, []);

  const requestedLoans = await api("/api/loans", { cookie: staffCookie });
  assert.equal(requestedLoans.result.loans[0].status, "Em uso");
  assert.match(requestedLoans.result.loans[0].createdAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.match(requestedLoans.result.loans[0].createdDate, /^\d{4}-\d{2}-\d{2}$/);
  const dueReminders = await api("/api/notifications", { cookie: staffCookie });
  assert.equal(dueReminders.result.reminders[0].id, loanRequest.result.id);
  const adminLoans = await api("/api/loans", { cookie: adminCookie });
  assert.ok(adminLoans.result.loans.some((loan) => loan.id === loanRequest.result.id));
  assert.equal(
    requestedLoans.result.loans[0].returnTime,
    requestedReturnAt.toLocaleString("pt-BR", {
      timeZone: "America/Sao_Paulo",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }),
  );
  assert.match(requestedLoans.result.loans[0].date, /^\d{2}\/\d{2}\/\d{4} às /);
  const occupiedRooms = await api("/api/rooms", { cookie: staffCookie });
  const occupiedRoom = occupiedRooms.result.rooms.find((room) => room.id === salaAulaId);
  assert.equal(occupiedRoom.loans.length, 1);
  assert.equal(occupiedRoom.loans[0].id, loanRequest.result.id);
  assert.equal(occupiedRoom.loans[0].device, "Dell - A");
  assert.equal(occupiedRoom.loans[0].qty, 2);
  assert.equal("responsible" in occupiedRoom.loans[0], false);
  const privateRooms = await api("/api/rooms", { cookie: publicUserCookie });
  assert.deepEqual(
    privateRooms.result.rooms.find((room) => room.id === salaAulaId).loans,
    [],
  );

  const devices = await api("/api/devices", { cookie: staffCookie });
  assert.equal(devices.result.devices.find((device) => device.id === 1).available, 33);

  const returned = await api(`/api/loans/${loanRequest.result.id}/return`, {
    method: "POST",
    cookie: staffCookie,
  });
  assert.equal(returned.response.status, 200);
  const repeatedReturn = await api(`/api/loans/${loanRequest.result.id}/return`, {
    method: "POST",
    cookie: staffCookie,
  });
  assert.equal(repeatedReturn.response.status, 200);
  assert.equal(repeatedReturn.result.message, "A devolução já havia sido registrada.");
  const availabilityAfterRepeatedReturn = await api("/api/devices", { cookie: staffCookie });
  assert.equal(
    availabilityAfterRepeatedReturn.result.devices.find((device) => device.id === 1).available,
    35,
  );
  const foreignRepeatedReturn = await api(`/api/loans/${loanRequest.result.id}/return`, {
    method: "POST",
    cookie: publicUserCookie,
  });
  assert.equal(foreignRepeatedReturn.response.status, 404);

  const history = await api("/api/history", { cookie: staffCookie });
  assert.equal(history.result.history[0].status, "Devolvido");
  const forbiddenHistoryClear = await api("/api/admin/history", {
    method: "DELETE",
    cookie: staffCookie,
  });
  assert.equal(forbiddenHistoryClear.response.status, 403);

  const activeLoanBeforeHistoryClear = await api("/api/loans", {
    method: "POST",
    cookie: staffCookie,
    body: {
      deviceId: 1,
      responsible: "Funcionário teste",
      qty: 1,
      roomId: salaAulaId,
      returnAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    },
  });
  assert.equal(activeLoanBeforeHistoryClear.response.status, 201);
  const clearedHistory = await api("/api/admin/history", {
    method: "DELETE",
    cookie: adminCookie,
  });
  assert.equal(clearedHistory.response.status, 200);
  assert.equal(clearedHistory.result.deletedCount, 1);
  const historyAfterClear = await api("/api/history", { cookie: adminCookie });
  assert.deepEqual(historyAfterClear.result.history, []);
  const loansAfterClear = await api("/api/loans", { cookie: staffCookie });
  assert.ok(loansAfterClear.result.loans.some(
    (loan) => loan.id === activeLoanBeforeHistoryClear.result.id && loan.status === "Em uso",
  ));
  const returnedActiveLoan = await api(
    `/api/loans/${activeLoanBeforeHistoryClear.result.id}/return`,
    { method: "POST", cookie: staffCookie },
  );
  assert.equal(returnedActiveLoan.response.status, 200);
  const secondHistoryClear = await api("/api/admin/history", {
    method: "DELETE",
    cookie: adminCookie,
  });
  assert.equal(secondHistoryClear.result.deletedCount, 1);
  const returnedRooms = await api("/api/rooms", { cookie: staffCookie });
  assert.deepEqual(
    returnedRooms.result.rooms.find((room) => room.id === salaAulaId).loans,
    [],
  );

  const activities = await api("/api/admin/activities", { cookie: adminCookie });
  assert.ok(activities.result.activities.some((activity) => activity.mensagem.includes("Empréstimo registrado")));

  const finalAvailability = await api("/api/devices", { cookie: staffCookie });
  assert.equal(finalAvailability.result.devices.find((device) => device.id === 1).available, 35);

  const adminLoan = await api("/api/loans", {
    method: "POST",
    cookie: adminCookie,
    body: {
      deviceId: 1,
      responsible: "Administração de teste",
      qty: 1,
      roomId: salaAulaId,
      returnAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    },
  });
  assert.equal(adminLoan.response.status, 201);
  const adminLoanList = await api("/api/loans", { cookie: adminCookie });
  assert.equal(adminLoanList.result.loans[0].status, "Em uso");
  const adminAvailability = await api("/api/devices", { cookie: adminCookie });
  assert.equal(adminAvailability.result.devices.find((device) => device.id === 1).available, 34);
  const adminReturn = await api(`/api/loans/${adminLoan.result.id}/return`, {
    method: "POST",
    cookie: adminCookie,
  });
  assert.equal(adminReturn.response.status, 200);
});

test("preserves unrecognized legacy device locations across server startup", async () => {
  serverProcess.kill("SIGTERM");
  await once(serverProcess, "exit");

  const testDatabase = new Database(testDatabasePath);
  testDatabase.prepare("UPDATE devices SET location = ? WHERE id = ?").run("Lab. 01", 2);
  testDatabase.prepare("UPDATE users SET email_verified = 0 WHERE rf = ?").run("2222222");
  testDatabase.exec(`
    CREATE TABLE email_verifications (
      user_id INTEGER PRIMARY KEY,
      token_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0
    )
  `);
  testDatabase.close();

  await startServer();
  const migratedDatabase = new Database(testDatabasePath, { readonly: true });
  const device = migratedDatabase.prepare("SELECT location FROM devices WHERE id = ?").get(2);
  const verified = migratedDatabase.prepare(
    "SELECT email_verified FROM users WHERE rf = ?",
  ).get("2222222");
  const legacyVerificationTable = migratedDatabase.prepare(`
    SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'email_verifications'
  `).get();
  migratedDatabase.close();
  assert.equal(device.location, "Lab. 01");
  assert.equal(verified.email_verified, 1);
  assert.equal(legacyVerificationTable, undefined);

  const blockedLegacyLoan = await api("/api/loans", {
    method: "POST",
    cookie: staffCookie,
    body: {
      deviceId: 2,
      responsible: "Funcionário teste",
      qty: 1,
      roomId: "lab-04",
      returnAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    },
  });
  assert.equal(blockedLegacyLoan.response.status, 409);

  const updateLegacyDevice = await api("/api/admin/devices/2", {
    method: "PUT",
    cookie: adminCookie,
    body: {
      name: "Lenovo ThinkPad E14",
      type: "Notebook",
      brand: "Lenovo",
      total: 10,
      location: "Lab. 01",
    },
  });
  assert.equal(updateLegacyDevice.response.status, 200, JSON.stringify(updateLegacyDevice.result));

  const classifyLegacyDevice = await api("/api/admin/devices/2", {
    method: "PUT",
    cookie: adminCookie,
    body: {
      name: "Lenovo ThinkPad E14",
      type: "Notebook",
      brand: "Lenovo",
      total: 10,
      location: "LMT",
    },
  });
  assert.equal(classifyLegacyDevice.response.status, 200);
});

test("developer admin access accepts only the configured 4-digit code from loopback", async () => {
  const invalidRm = await api("/api/dev/auth/login", {
    method: "POST",
    body: { rm: "420" },
  });
  assert.equal(invalidRm.response.status, 400);

  const devLogin = await api("/api/dev/auth/login", {
    method: "POST",
    body: { rf: "4201" },
  });
  assert.equal(devLogin.response.status, 200);
  assert.equal(devLogin.result.user.isDeveloper, true);
  const devCookie = devLogin.response.headers.get("set-cookie").split(";")[0];
  const adminUsers = await api("/api/admin/users", { cookie: devCookie });
  assert.equal(adminUsers.response.status, 200);
  assert.ok(adminUsers.result.users.every((user) => user.registro !== "4201"));

  const devLookup = new Database(testDatabasePath);
  const devId = devLookup.prepare("SELECT id FROM users WHERE rf = ?").get("4201").id;
  devLookup.close();
  const blockedDevActivation = await api(`/api/admin/users/${devId}/active`, {
    method: "PUT",
    cookie: adminCookie,
    body: { active: false },
  });
  assert.equal(blockedDevActivation.response.status, 400);

  const blockedPasswordChange = await api("/api/auth/change-password", {
    method: "POST",
    body: {
      rm: "4201",
      currentPassword: "00000000",
      newPassword: "OutraSenha#2026",
    },
  });
  assert.equal(blockedPasswordChange.response.status, 400);
});

test("retains accounts, inventory and loan history after a server restart", async () => {
  serverProcess.kill("SIGTERM");
  await once(serverProcess, "exit");
  await startServer();

  const login = await api("/api/auth/login", {
    method: "POST",
    body: { rm: "1234567", password: "AdminSenha#2026" },
  });
  assert.equal(login.response.status, 200);
  adminCookie = login.response.headers.get("set-cookie").split(";")[0];

  const inventory = await api("/api/devices", { cookie: adminCookie });
  assert.ok(inventory.result.devices.length >= 5);
  assert.ok(inventory.result.devices.some((device) => device.name === "Dell - A"));
  assert.equal(inventory.result.devices.some((device) => device.name === "Dell Latitude 5420"), false);

  const persistedHistory = await api("/api/history", { cookie: adminCookie });
  assert.equal(persistedHistory.result.history[0].device, "Dell - A");
});

test("removes retired devices and their loan records during database migration", () => {
  const migrationDatabasePath = path.join(temporaryDirectory, "retired-devices.sqlite");
  const migrationEnvironment = {
    ...serverEnvironment,
    DATABASE_PATH: migrationDatabasePath,
  };
  const initializeDatabase = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import { database } from "./server/database.js";
       database.prepare("DELETE FROM app_migrations WHERE name = ?")
         .run("remove-retired-device-records-v1");
       const names = ["Dell Latitude 5420", "Lenovo ThinkPad E14", "Samsung Galaxy A54"];
       const insertDevice = database.prepare(
         "INSERT INTO devices (name, type, brand, total, available, location) VALUES (?, 'Notebook', 'Legada', 1, 1, 'LMT')",
       );
       const insertLoan = database.prepare(
         "INSERT INTO loans (owner_id, device_id, responsible, qty, room_id, created_at, return_time, status, returned_at) VALUES (?, ?, 'Teste', 1, 'lab-01', ?, '12:00', 'Devolvido', ?)",
       );
       const ownerId = database.prepare("SELECT id FROM users WHERE rf = ?").get("1234567").id;
       for (const name of names) {
         const deviceId = insertDevice.run(name).lastInsertRowid;
         const now = new Date().toISOString();
         insertLoan.run(ownerId, deviceId, now, now);
       }
       const currentDeviceId = database.prepare("SELECT id FROM devices WHERE name = ?").get("Dell - A").id;
       const now = new Date().toISOString();
       insertLoan.run(ownerId, currentDeviceId, now, now);
       database.close();`,
    ],
    { cwd: path.resolve("."), env: migrationEnvironment, encoding: "utf8", timeout: 10_000 },
  );
  assert.equal(initializeDatabase.status, 0, initializeDatabase.stderr);

  const migrateDatabase = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import { database } from "./server/database.js";
       const names = ["Dell Latitude 5420", "Lenovo ThinkPad E14", "Samsung Galaxy A54"];
       const placeholders = names.map(() => "?").join(", ");
       const devices = database.prepare(
         "SELECT COUNT(*) AS count FROM devices WHERE name IN (" + placeholders + ")",
       ).get(...names).count;
       const loans = database.prepare(
         "SELECT COUNT(*) AS count FROM loans JOIN devices ON devices.id = loans.device_id WHERE devices.name IN (" + placeholders + ")",
       ).get(...names).count;
       const retainedLoans = database.prepare(
         "SELECT COUNT(*) AS count FROM loans JOIN devices ON devices.id = loans.device_id WHERE devices.name = ?",
       ).get("Dell - A").count;
       console.log(JSON.stringify({ devices, loans, retainedLoans }));
       database.close();`,
    ],
    { cwd: path.resolve("."), env: migrationEnvironment, encoding: "utf8", timeout: 10_000 },
  );
  assert.equal(migrateDatabase.status, 0, migrateDatabase.stderr);
  assert.deepEqual(JSON.parse(migrateDatabase.stdout.trim().split(/\r?\n/).at(-1)), {
    devices: 0,
    loans: 0,
    retainedLoans: 1,
  });
});

test("sends a single 24-hour reminder email for an active loan", async () => {
  const smtp = await createSmtpServer();
  try {
    serverProcess.kill("SIGTERM");
    await once(serverProcess, "exit");

    const testDatabase = new Database(testDatabasePath);
    const owner = testDatabase.prepare("SELECT id FROM users WHERE rf = ?").get("2222222");
    const dueAt = new Date(Date.now() + 23 * 60 * 60 * 1000).toISOString();
    const createdAt = new Date().toISOString();
    const loan = testDatabase.prepare(`
      INSERT INTO loans (
        owner_id, device_id, responsible, qty, room_id, department,
        created_at, return_time, due_at, status
      ) VALUES (?, 1, 'FUNCIONÁRIO TESTE', 1, 'lab-04', 'Professor(a)', ?, ?, ?, 'Em uso')
    `).run(
      owner.id,
      createdAt,
      new Date(dueAt).toLocaleTimeString("pt-BR", {
        timeZone: "America/Sao_Paulo",
        hour: "2-digit",
        minute: "2-digit",
      }),
      dueAt,
    );
    const loanId = Number(loan.lastInsertRowid);
    testDatabase.prepare("UPDATE devices SET available = available - 1 WHERE id = 1").run();
    testDatabase.close();

    serverEnvironment.SMTP_HOST = "127.0.0.1";
    serverEnvironment.SMTP_PORT = String(smtp.port);
    serverEnvironment.SMTP_FROM = "agenda@senaisp.edu.br";
    await startServer();

    const deadline = Date.now() + 10_000;
    while (Date.now() < deadline) {
      const checkDatabase = new Database(testDatabasePath, { readonly: true });
      const reminder = checkDatabase.prepare(`
        SELECT reminder_type FROM loan_reminder_emails WHERE loan_id = ?
      `).get(loanId);
      checkDatabase.close();
      if (reminder) {
        assert.equal(reminder.reminder_type, "due-soon");
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }

    const storedReminder = new Database(testDatabasePath, { readonly: true });
    const sentReminder = storedReminder.prepare(`
      SELECT reminder_type FROM loan_reminder_emails WHERE loan_id = ?
    `).get(loanId);
    storedReminder.close();
    assert.equal(sentReminder?.reminder_type, "due-soon");
    assert.equal(smtp.messages.length, 1);
    assert.match(smtp.messages[0], /Subject: =\?UTF-8\?Q\?Lembrete_de_devolu=C3=A7=C3=A3o/);
    assert.match(smtp.messages[0], /staff@senaisp\.edu\.br/);
  } finally {
    await new Promise((resolve, reject) =>
      smtp.server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

test("limits repeated failed logins to a 30-second window", async () => {
  let response;
  let result;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    ({ response, result } = await api("/api/auth/login", {
      method: "POST",
      body: { rm: "9999999", password: "00000000" },
    }));
    if (response.status === 429) break;
    assert.equal(response.status, 401);
  }
  assert.equal(response.status, 429);
  assert.match(result.error, /30 segundos/);
});

test("retains the seven newest SQLite backups in the configured directory", async () => {
  serverProcess.kill("SIGTERM");
  await once(serverProcess, "exit");

  const backupDirectory = path.join(temporaryDirectory, "retention-backups");
  await fs.promises.mkdir(backupDirectory, { recursive: true });
  await Promise.all(
    Array.from({ length: 8 }, (_, index) =>
      fs.promises.writeFile(
        path.join(backupDirectory, `sesi-2000-01-01T00-00-0${index}.000Z.db`),
        "old backup",
      ),
    ),
  );
  serverEnvironment.BACKUP_DIRECTORY = backupDirectory;
  serverEnvironment.SMTP_HOST = "";
  serverEnvironment.SMTP_PORT = "";
  serverEnvironment.SMTP_USER = "";
  serverEnvironment.SMTP_PASSWORD = "";
  serverEnvironment.SMTP_FROM = "";
  await startServer();

  const deadline = Date.now() + 10_000;
  let backups = [];
  while (Date.now() < deadline) {
    backups = (await fs.promises.readdir(backupDirectory))
      .filter((name) => /^sesi-.*\.db$/.test(name));
    if (backups.length === 7) break;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  assert.equal(backups.length, 7);
  const createdBackup = backups.find((name) => !name.startsWith("sesi-2000-"));
  assert.ok(createdBackup);
  const backupDatabase = new Database(path.join(backupDirectory, createdBackup), {
    readonly: true,
  });
  assert.equal(backupDatabase.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
  backupDatabase.close();
});

test("requires and bootstraps a real administrator for production", async () => {
  const productionDatabasePath = path.join(temporaryDirectory, "production.sqlite");
  const fixtureEnvironment = {
    ...process.env,
    NODE_ENV: "test",
    DATABASE_PATH: productionDatabasePath,
    BOOTSTRAP_ADMIN_RF: "",
    BOOTSTRAP_ADMIN_RM: "",
    BOOTSTRAP_ADMIN_NAME: "",
    BOOTSTRAP_ADMIN_EMAIL: "",
    BOOTSTRAP_ADMIN_PASSWORD: "",
    BOOTSTRAP_ADMIN_ROLE: "",
    DEV_ADMIN_RF: "",
    DEV_ADMIN_RM: "",
  };
  const fixture = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import { database } from "./server/database.js";
       database.prepare("INSERT INTO users (rf, name, email, role, password_hash, password_updated_at) VALUES (?, ?, ?, ?, ?, ?)")
         .run("7654321", "Conta de teste", "staff@senaisp.edu.br", "Professor(a)", "fixture", new Date().toISOString());
       database.close();`,
    ],
    { cwd: path.resolve("."), env: fixtureEnvironment, encoding: "utf8", timeout: 10_000 },
  );
  assert.equal(fixture.status, 0, fixture.stderr);

  const port = await freePort();
  const productionEnvironment = {
    ...fixtureEnvironment,
    NODE_ENV: "production",
    PORT: String(port),
    SMTP_HOST: "",
    SMTP_PORT: "",
    SMTP_USER: "",
    SMTP_PASSWORD: "",
    SMTP_FROM: "",
    SMTP_SECURE: "false",
    EXPOSE_PASSWORD_RESET_CODE: "",
    BACKUP_DIRECTORY: path.join(temporaryDirectory, "production-backups"),
  };
  const missingAdministrator = spawnSync(
    process.execPath,
    ["server/index.js"],
    { cwd: path.resolve("."), env: productionEnvironment, encoding: "utf8", timeout: 10_000 },
  );
  assert.notEqual(missingAdministrator.status, 0);
  assert.match(missingAdministrator.stderr, /No active administrator exists/);

  const serverPort = await freePort();
  const serverEnvironment = {
    ...productionEnvironment,
    PORT: String(serverPort),
    BOOTSTRAP_ADMIN_RF: "1234567",
    BOOTSTRAP_ADMIN_NAME: "Administração de produção",
    BOOTSTRAP_ADMIN_EMAIL: "production-admin@senaisp.edu.br",
    BOOTSTRAP_ADMIN_PASSWORD: "ProductionAdmin#2026",
    BOOTSTRAP_ADMIN_ROLE: "Secretaria",
  };
  const productionServer = spawn(process.execPath, ["server/index.js"], {
    cwd: path.resolve("."),
    stdio: "ignore",
    env: serverEnvironment,
  });

  try {
    const url = `http://127.0.0.1:${serverPort}/api/setup/status`;
    const deadline = Date.now() + 10_000;
    let setup;
    while (Date.now() < deadline) {
      if (productionServer.exitCode !== null) {
        throw new Error("Production server exited before becoming ready.");
      }
      try {
        const response = await fetch(url);
        if (response.ok) {
          setup = await response.json();
          break;
        }
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    }

    assert.equal(setup?.hasAdmin, true);
    assert.equal(setup?.developerAccess, false);
    const productionBaseUrl = `http://127.0.0.1:${serverPort}`;
    const homePage = await fetch(`${productionBaseUrl}/`);
    assert.equal(homePage.status, 200);
    assert.match(homePage.headers.get("content-type") || "", /text\/html/i);
    assert.match(await homePage.text(), /Agenda LMT/);
    const favicon = await fetch(`${productionBaseUrl}/favicon.svg`);
    assert.equal(favicon.status, 200);
    assert.match(favicon.headers.get("content-type") || "", /image\/svg\+xml/i);

    const resetRequest = (rf) => fetch(
      `${productionBaseUrl}/api/auth/password-reset/request`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({ rf }),
      },
    );
    const resetForExistingUser = await resetRequest("1234567");
    const existingUserError = await resetForExistingUser.json();
    const resetForUnknownUser = await resetRequest("7654321");
    const unknownUserError = await resetForUnknownUser.json();
    assert.equal(resetForExistingUser.status, 503);
    assert.equal(resetForUnknownUser.status, 503);
    assert.equal(existingUserError.error, unknownUserError.error);

    const developerLogin = await fetch(`${productionBaseUrl}/api/dev/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest",
      },
      body: JSON.stringify({ rf: "4201" }),
    });
    assert.equal(developerLogin.status, 404);
    const database = new Database(productionDatabasePath, { readonly: true });
    const administrator = database.prepare(
      "SELECT role FROM users WHERE rf = ? AND active = 1 AND is_dev = 0",
    ).get("1234567");
    database.close();
    assert.equal(administrator.role, "Secretaria");
  } finally {
    if (productionServer.exitCode === null) {
      productionServer.kill("SIGTERM");
      await once(productionServer, "exit");
    }
  }
});

test("migrates legacy RM databases and accepts legacy environment variable names", () => {
  const legacyDatabasePath = path.join(temporaryDirectory, "legacy-rm.sqlite");
  const legacyEnvironment = {
    ...process.env,
    NODE_ENV: "test",
    DATABASE_PATH: legacyDatabasePath,
    BOOTSTRAP_ADMIN_RF: "",
    BOOTSTRAP_ADMIN_RM: "1234567",
    BOOTSTRAP_ADMIN_NAME: "Administração legada",
    BOOTSTRAP_ADMIN_EMAIL: "legacy-admin@senaisp.edu.br",
    BOOTSTRAP_ADMIN_PASSWORD: "SenhaAdminLegada#2026",
    BOOTSTRAP_ADMIN_ROLE: "Secretaria",
    DEV_ADMIN_RF: "",
    DEV_ADMIN_RM: "4201",
  };
  const migration = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import Database from "better-sqlite3";
       const legacy = new Database(process.env.DATABASE_PATH);
       legacy.exec(\`
         CREATE TABLE users (
           id INTEGER PRIMARY KEY AUTOINCREMENT,
           rm TEXT NOT NULL UNIQUE COLLATE NOCASE,
           name TEXT NOT NULL,
           email TEXT NOT NULL UNIQUE COLLATE NOCASE,
           role TEXT NOT NULL,
           password_hash TEXT NOT NULL,
           active INTEGER NOT NULL DEFAULT 1,
           is_dev INTEGER NOT NULL DEFAULT 0,
           requested_admin_role TEXT,
           email_verified INTEGER NOT NULL DEFAULT 1,
           password_updated_at TEXT,
           created_at TEXT NOT NULL DEFAULT (datetime('now'))
         )
       \`);
       legacy.prepare("INSERT INTO users (rm, name, email, role, password_hash, password_updated_at) VALUES (?, ?, ?, ?, ?, ?)")
         .run("1111111", "Conta antiga", "old@senaisp.edu.br", "Professor(a)", "fixture", new Date().toISOString());
       legacy.close();
       const { database } = await import("./server/database.js");
       const columns = database.prepare("PRAGMA table_info(users)").all().map(({ name }) => name);
       const users = database.prepare("SELECT rf, role, is_dev FROM users ORDER BY rf").all();
       console.log(JSON.stringify({ columns, users }));
       database.close();`,
    ],
    { cwd: path.resolve("."), env: legacyEnvironment, encoding: "utf8", timeout: 10_000 },
  );
  assert.equal(migration.status, 0, migration.stderr);
  const result = JSON.parse(migration.stdout.trim().split(/\r?\n/).at(-1));
  assert.ok(result.columns.includes("rf"));
  assert.ok(!result.columns.includes("rm"));
  assert.ok(result.users.some((user) => user.rf === "1111111" && user.role === "Professor(a)"));
  assert.ok(result.users.some((user) => user.rf === "1234567" && user.role === "Secretaria"));
  assert.ok(result.users.some((user) => user.rf === "4201" && user.is_dev === 1));
});

test("rebuilds partially migrated users tables without losing session references", () => {
  const partialDatabasePath = path.join(temporaryDirectory, "partial-rf.sqlite");
  const partialEnvironment = {
    ...process.env,
    NODE_ENV: "test",
    DATABASE_PATH: partialDatabasePath,
    BOOTSTRAP_ADMIN_RF: "",
    BOOTSTRAP_ADMIN_RM: "",
    BOOTSTRAP_ADMIN_NAME: "",
    BOOTSTRAP_ADMIN_EMAIL: "",
    BOOTSTRAP_ADMIN_PASSWORD: "",
    BOOTSTRAP_ADMIN_ROLE: "",
    DEV_ADMIN_RF: "",
    DEV_ADMIN_RM: "",
  };
  const migration = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import Database from "better-sqlite3";
       const partial = new Database(process.env.DATABASE_PATH);
       partial.exec(\`
         CREATE TABLE users (
           id INTEGER PRIMARY KEY AUTOINCREMENT,
           rf TEXT,
           rm TEXT NOT NULL UNIQUE COLLATE NOCASE,
           name TEXT NOT NULL,
           email TEXT NOT NULL UNIQUE COLLATE NOCASE,
           role TEXT NOT NULL,
           password_hash TEXT NOT NULL,
           active INTEGER NOT NULL DEFAULT 1,
           is_dev INTEGER NOT NULL DEFAULT 0,
           requested_admin_role TEXT,
           email_verified INTEGER NOT NULL DEFAULT 1,
           password_updated_at TEXT,
           created_at TEXT NOT NULL DEFAULT (datetime('now'))
         );
         CREATE TABLE sessions (
           token_hash TEXT PRIMARY KEY,
           user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
           expires_at TEXT NOT NULL
         );
         INSERT INTO users (id, rf, rm, name, email, role, password_hash, password_updated_at)
           VALUES (1, '', '7654321', 'Conta parcial', 'partial@senaisp.edu.br', 'Professor(a)', 'fixture', '2026-01-01T00:00:00.000Z');
         INSERT INTO sessions VALUES ('session-hash', 1, '2099-01-01T00:00:00.000Z');
       \`);
       partial.close();
       const { database } = await import("./server/database.js");
       const columns = database.prepare("PRAGMA table_info(users)").all().map(({ name }) => name);
       const user = database.prepare("SELECT rf FROM users WHERE id = 1").get();
       const sessionCount = database.prepare("SELECT COUNT(*) AS count FROM sessions WHERE user_id = 1").get().count;
       const violations = database.pragma("foreign_key_check");
       console.log(JSON.stringify({ columns, user, sessionCount, violations }));`,
    ],
    { cwd: path.resolve("."), env: partialEnvironment, encoding: "utf8", timeout: 10_000 },
  );
  assert.equal(migration.status, 0, migration.stderr);
  const result = JSON.parse(migration.stdout.trim().split(/\r?\n/).at(-1));
  assert.ok(result.columns.includes("rf"));
  assert.ok(!result.columns.includes("rm"));
  assert.equal(result.user.rf, "7654321");
  assert.equal(result.sessionCount, 1);
  assert.deepEqual(result.violations, []);
});
