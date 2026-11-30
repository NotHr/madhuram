export const normalizePhone = (s) => String(s || "").replace(/[\s()-]/g, "");
export async function personal(db, req, action, u) {
  if (action === "lookup") {
    const q = new URL(req.url).searchParams.get("q")?.trim().replace(/^@/, "");
    return Response.json(
      q
        ? await db.all(
            "SELECT name,handle FROM users WHERE handle<>? AND (instr(lower(name),lower(?)) OR instr(handle,lower(?))) LIMIT 12",
            u.handle,
            q,
            q,
          )
        : [],
    );
  }
  if (action !== "profile") return null;
  if (req.method === "POST") {
    const { about = "", photo = "", phone } = await req.json();
    const number = normalizePhone(phone);
    if (!/^\+[1-9]\d{7,14}$/.test(number))
      return Response.json(
        { error: "Enter a phone number with country code." },
        { status: 400 },
      );
    if (
      photo &&
      (!/^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(photo) ||
        photo.length > 1500000)
    )
      return Response.json(
        { error: "Use a PNG, JPEG or WebP image smaller than 1 MB." },
        { status: 400 },
      );
    if (
      await db.get(
        "SELECT 1 FROM profiles WHERE phone=? AND handle<>?",
        number,
        u.handle,
      )
    )
      return Response.json(
        { error: "Phone number already registered." },
        { status: 409 },
      );
    await db.run(
      "INSERT INTO profiles VALUES(?,?,?,?) ON CONFLICT(handle) DO UPDATE SET phone=excluded.phone,about=excluded.about,photo=excluded.photo",
      u.handle,
      number,
      String(about).slice(0, 600),
      photo,
    );
  }
  return Response.json({
    ...u,
    ...(await db.get(
      "SELECT phone,about,photo FROM profiles WHERE handle=?",
      u.handle,
    )),
    history: await db.all(
      `SELECT spaces.name space,json_extract(body,'$.title') title,json_extract(body,'$.date') date FROM stories JOIN seats ON seats.token=stories.token JOIN spaces ON spaces.token=stories.token WHERE seats.handle=? AND json_extract(body,'$.authorId')=? ORDER BY stories.rowid DESC`,
      u.handle,
      u.handle,
    ),
  });
}
