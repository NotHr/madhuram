import { Buffer } from "node:buffer";
import { normalizePhone, personal } from "./extras";
import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
const hash = (x) => createHash("sha256").update(x).digest("hex");
export async function viewer(db, req) {
  const key = req.headers
    .get("cookie")
    ?.match(/(?:^|;\s*)madhuram_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  return (
    key &&
    (await db.get(
      "SELECT u.handle,u.name FROM sessions s JOIN users u ON u.handle=s.handle WHERE key=? AND expires>?",
      hash(key),
      Date.now(),
    ))
  );
}
const err = (error, status) => Response.json({ error }, { status });
export async function identity(db, req, action, user) {
  if (
    req.method === "POST" &&
    ["register", "login", "logout"].includes(action)
  ) {
    if (
      req.headers.get("origin") &&
      new URL(req.headers.get("origin")).host !== req.headers.get("host")
    )
      return err("Invalid origin", 403);
    if (action === "logout") {
      const k = req.headers
        .get("cookie")
        ?.match(/madhuram_session=([a-f0-9]{64})/)?.[1];
      if (k) await db.run("DELETE FROM sessions WHERE key=?", hash(k));
      return Response.json(
        { ok: true },
        {
          headers: {
            "Set-Cookie":
              "madhuram_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
          },
        },
      );
    }
    const o = await req.json(),
      input = String(o.handle || "")
        .trim()
        .toLowerCase(),
      phone = normalizePhone(o.phone),
      handle =
        action === "login" && input.startsWith("+")
          ? (
              await db.get(
                "SELECT handle FROM profiles WHERE phone=?",
                normalizePhone(input),
              )
            )?.handle || "unknown-invalid"
          : input,
      password = String(o.password || "");
    if (
      !/^[a-z0-9_]{3,30}$/.test(handle) ||
      password.length < 8 ||
      password.length > 200
    )
      return err(
        "Use a 3–30 character username and a password of 8–200 characters.",
        400,
      );
    let u;
    if (action === "register") {
      const name = String(o.name || "")
        .trim()
        .slice(0, 80);
      if (!name) return err("Enter your name.", 400);
      if (!/^\+[1-9]\d{7,14}$/.test(phone))
        return err("Enter a phone number including country code.", 400);
      if (await db.get("SELECT 1 FROM profiles WHERE phone=?", phone))
        return err("That phone number is already registered.", 409);
      const salt = randomBytes(16).toString("hex");
      try {
        await db.batch([
          [
            "INSERT INTO users VALUES(?,?,?,?)",
            handle,
            name,
            salt,
            scryptSync(password, salt, 32).toString("hex"),
          ],
          ["INSERT INTO profiles VALUES(?,?,?,?)", handle, phone, "", ""],
        ]);
      } catch (error) {
        if (String(error.message).includes("UNIQUE"))
          return err(
            "That phone number or username is already registered.",
            409,
          );
        throw error;
      }
      u = { handle, name };
    } else {
      u = await db.get("SELECT * FROM users WHERE handle=?", handle);
      if (
        !u ||
        !timingSafeEqual(
          scryptSync(password, u.salt, 32),
          Buffer.from(u.pw, "hex"),
        )
      ) {
        return err("Incorrect username or password.", 401);
      }
    }
    const key = randomBytes(32).toString("hex");
    await db.run(
      "INSERT INTO sessions VALUES(?,?,?)",
      hash(key),
      handle,
      Date.now() + 30 * 86400000,
    );
    return Response.json(
      { handle, name: u.name },
      {
        headers: {
          "Set-Cookie": `madhuram_session=${key}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000${new URL(req.url).protocol === "https:" ? "; Secure" : ""}`,
        },
      },
    );
  }
  if (!user) return err("Please sign in.", 401);
  if (["lookup", "profile"].includes(action))
    return personal(db, req, action, user);
  if (action === "me")
    return Response.json({
      ...user,
      unread: await db.all(
        "SELECT i.id,i.token,u.name,s.name space FROM inbox i JOIN users u ON u.handle=i.target JOIN spaces s ON s.token=i.token WHERE i.viewer=? AND i.seen=0 ORDER BY i.id DESC LIMIT 30",
        user.handle,
      ),
      spaces: await db.all(
        "SELECT spaces.token,name,admin FROM seats JOIN spaces ON spaces.token=seats.token WHERE handle=?",
        user.handle,
      ),
    });
  return null;
}
export async function membership(db, req, action, t, u, seat) {
  if (action === "search") {
    if (!seat.admin) return err("Admin access required.", 403);
    const q = new URL(req.url).searchParams.get("q")?.trim().replace(/^@/, "");
    return Response.json(
      q
        ? await db.all(
            "SELECT handle,name FROM users WHERE (instr(handle,lower(?)) OR instr(lower(name),lower(?))) AND handle NOT IN (SELECT handle FROM seats WHERE token=?) LIMIT 15",
            q,
            q,
            t,
          )
        : [],
    );
  }
  if (action === "member" && req.method === "POST") {
    if (!seat.admin) return err("Only the space admin can add members.", 403);
    const { handle } = await req.json();
    if (!(await db.get("SELECT 1 FROM users WHERE handle=?", handle)))
      return err("Profile not found.", 404);
    try {
      await db.batch([
        ["INSERT INTO seats VALUES(?,?,0)", t, handle],
        [
          "INSERT INTO inbox(token,viewer,target) SELECT token,handle,? FROM seats WHERE token=? AND handle<>?",
          handle,
          t,
          handle,
        ],
      ]);
    } catch (error) {
      if (String(error.message).includes("UNIQUE"))
        return err("Already a member.", 409);
      throw error;
    }
    return Response.json({ ok: true });
  }
  if (["relation", "ack"].includes(action) && req.method === "POST") {
    const { handle, label } = await req.json();
    if (
      !(await db.get(
        "SELECT 1 FROM seats WHERE token=? AND handle=?",
        t,
        handle,
      )) ||
      u.handle === handle
    )
      return err("Invalid member.", 400);
    if (action === "relation")
      await db.run(
        "INSERT OR REPLACE INTO kin VALUES(?,?,?,?)",
        t,
        u.handle,
        handle,
        String(label || "")
          .trim()
          .slice(0, 80),
      );
    await db.run(
      "UPDATE inbox SET seen=1 WHERE token=? AND viewer=? AND target=?",
      t,
      u.handle,
      handle,
    );
    return Response.json({ ok: true });
  }
  if (action === "people")
    return Response.json({
      admin: !!seat.admin,
      self: u.handle,
      members: await db.all(
        `SELECT u.handle,u.name,COALESCE(k.label,'') relation,(SELECT count(*) FROM stories WHERE token=s.token AND json_extract(body,'$.authorId')=u.handle) count FROM seats s JOIN users u ON u.handle=s.handle LEFT JOIN kin k ON k.token=s.token AND k.viewer=? AND k.target=u.handle WHERE s.token=?`,
        u.handle,
        t,
      ),
      notices: await db.all(
        "SELECT i.id,i.target handle,u.name,i.seen FROM inbox i JOIN users u ON u.handle=i.target WHERE i.token=? AND i.viewer=? ORDER BY id DESC",
        t,
        u.handle,
      ),
    });
  return null;
}
