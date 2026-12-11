import { describe, expect, it } from "vitest";
import { composePost } from "./post-text";
import { readWrittenPost } from "./write-post";

const subject = { passage: "Al-Asr 103:1-3", translation: "By time,", reciter: "Someone" };

describe("readWrittenPost", () => {
  it("reads JSON, even in a code block", () => {
    const answer = '```json\n{"title":" Time ","hook":"Reflect.","hashtags":["#quran","al-asr"]}\n```';
    expect(readWrittenPost(answer)).toEqual({ title: "Time", hook: "Reflect.", hashtags: ["#quran", "#alasr"] });
  });

  it("refuses an incomplete answer", () => {
    expect(() => readWrittenPost('{"title":"Time"}')).toThrow();
    expect(() => readWrittenPost("Sorry")).toThrow();
  });
});

describe("composePost", () => {
  it("works without AI", () => {
    const post = composePost(subject);
    expect(post.title).toBe("Al-Asr 103:1-3");
    expect(post.caption).toBe("“By time,”\n\nAl-Asr 103:1-3\nRecited by Someone");
  });

  it("puts AI's words above the ayah", () => {
    const post = composePost(subject, { title: "Time", hook: "Reflect.", hashtags: ["#quran"] });
    expect(post).toEqual({ title: "Time", caption: "Reflect.\n\n“By time,”\n\nAl-Asr 103:1-3\nRecited by Someone", hashtags: "#quran" });
  });
});
