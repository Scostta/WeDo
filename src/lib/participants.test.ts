import { describe, expect, it } from "vitest";
import { checkParticipants, nameError, sameName } from "./participants";
import { hashAccessCode, newInviteCode, normalizeInviteCode } from "./invite";
import { deviceUrl, inviteUrl } from "./links";

describe("participants", () => {
  it("compares names without accents, case or extra spaces", () => {
    expect(sameName("Patricia", " patrícia ")).toBe(true);
    expect(sameName("Ana  María", "ana maria")).toBe(true);
    expect(sameName("Ana", "Anabel")).toBe(false);
  });

  it("ignores empty rows and tidies names", () => {
    expect(checkParticipants(" Patricia ", ["Marcos", "", "  ", " Lucía  Gómez "])).toEqual({
      ok: true,
      myName: "Patricia",
      others: ["Marcos", "Lucía Gómez"],
    });
  });

  it("asks for my name", () => {
    expect(checkParticipants("  ", ["Marcos"])).toEqual({ ok: false, error: "Escribe tu nombre." });
  });

  it("rejects repeated names, mine included", () => {
    expect(checkParticipants("Patricia", ["patricia"])).toEqual({
      ok: false,
      error: "Ya hay alguien llamado patricia.",
    });
    expect(checkParticipants("Patricia", ["Marcos", "MARCOS"])).toMatchObject({ ok: false });
  });

  it("limits names and the number of people", () => {
    expect(nameError("x".repeat(41), [])).toBe("Máximo 40 letras.");
    const many = Array.from({ length: 21 }, (_, i) => `P${i}`);
    expect(checkParticipants("Yo", many)).toEqual({ ok: false, error: "Como mucho 20 participantes." });
    expect(checkParticipants("Yo", many.slice(0, 20))).toMatchObject({ ok: true });
  });
});

describe("links", () => {
  it("invite and device links", () => {
    expect(inviteUrl("https://wedo.app", "CASA-4KQ7")).toBe("https://wedo.app/unirse/CASA-4KQ7");
    expect(deviceUrl("https://wedo.app", "K7QM-3XPA")).toBe("https://wedo.app/dispositivo/K7QM-3XPA");
  });

  it("device codes are stored as a sha256 of the normalized code", () => {
    const code = newInviteCode();
    expect(hashAccessCode(normalizeInviteCode(code.toLowerCase())!)).toBe(hashAccessCode(code));
    expect(hashAccessCode(code)).toMatch(/^[0-9a-f]{64}$/);
  });
});
