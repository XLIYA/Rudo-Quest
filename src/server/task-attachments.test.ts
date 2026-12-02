import { describe, expect, it } from "vitest";
import { isTaskAttachmentContentValid } from "./task-attachments";

describe("task attachment byte validation", () => {
  it("accepts a PDF signature and rejects spoofed PDF bytes", async () => {
    await expect(
      isTaskAttachmentContentValid(Buffer.from("%PDF-1.7\nbody"), "application/pdf"),
    ).resolves.toBe(true);
    await expect(
      isTaskAttachmentContentValid(
        Buffer.from("<html>payload</html>"),
        "application/pdf",
      ),
    ).resolves.toBe(false);
  });

  it("requires valid JSON content", async () => {
    await expect(
      isTaskAttachmentContentValid(Buffer.from('{"safe":true}'), "application/json"),
    ).resolves.toBe(true);
    await expect(
      isTaskAttachmentContentValid(Buffer.from("not-json"), "application/json"),
    ).resolves.toBe(false);
  });
});

describe("voice attachment signatures", () => {
  it("validates a PCM WAV and rejects a truncated chunk", async () => {
    const b = Buffer.alloc(46);
    b.write("RIFF");
    b.writeUInt32LE(38, 4);
    b.write("WAVEfmt ", 8);
    b.writeUInt32LE(16, 16);
    b.writeUInt16LE(1, 20);
    b.writeUInt16LE(1, 22);
    b.writeUInt32LE(8000, 24);
    b.writeUInt32LE(16000, 28);
    b.writeUInt16LE(2, 32);
    b.writeUInt16LE(16, 34);
    b.write("data", 36);
    b.writeUInt32LE(2, 40);
    expect(await isTaskAttachmentContentValid(b, "audio/wav")).toBe(true);
    expect(await isTaskAttachmentContentValid(b.subarray(0, 44), "audio/wav")).toBe(
      false,
    );
  });
  it("rejects text declared as a browser recording", async () => {
    for (const mime of ["audio/ogg", "audio/mp4", "audio/webm"])
      expect(await isTaskAttachmentContentValid(Buffer.from("voice"), mime)).toBe(false);
  });
});
