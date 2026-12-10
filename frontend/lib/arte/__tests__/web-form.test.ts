import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { applyLinks, formText, formsIn } from "../web-form";

const glogau = readFileSync(path.join(__dirname, "fixtures", "glogau-form.html"), "utf8");

describe("formsIn", () => {
  it("[caso:glogauair-online] reads a real application form (GlogauAIR, Gravity Forms) with its questions, options and limits", () => {
    const t = formsIn(glogau)!;
    expect(t).toContain("Artist Name for Representation at GlogauAIR");
    expect(t).toContain("Artist statement");
    expect(t).toMatch(/Max\. 600 characters/);
    expect(t).toContain("[file upload");
    expect(t).toMatch(/Painting[\s\S]*Drawing/);
    expect(t).toContain("900 EU");
    expect(t).not.toMatch(/<|gform_|input_168/);   // no markup or field ids reach the model
  });

  it("[caso:glogauair-online] skips search, login and newsletter forms", () => {
    expect(formsIn('<form><input type="search" name="s"><button>Go</button></form>')).toBeNull();
    expect(formsIn('<form><input name="u"><input type="password" name="p"><input name="x"></form>')).toBeNull();
    expect(formsIn('<form><input type="email"><input type="hidden"><input type="submit"></form>')).toBeNull();
    // Mailchimp's embed (with its honeypot) and a Contact Form 7 contact form are not applications
    expect(formsIn('<form action="https://x.us1.list-manage.com/subscribe/post" method="post"><input type="email" name="EMAIL"><input name="FNAME"><input name="LNAME"><input type="text" tabindex="-1" name="b_x"><textarea name="m"></textarea></form>')).toBeNull();
    expect(formsIn('<form class="wpcf7-form"><input name="your-name"><input type="email" name="your-email"><textarea name="your-message"></textarea><input type="submit"></form>')).toBeNull();
    expect(formsIn('<form><input><input><input><input><input><input></form>'), "no written answer or file: a registration, not an application").toBeNull();
  });
});

describe("formText", () => {
  it("marks each field: required, limits, choices, uploads, and decodes entities", () => {
    const t = formText(`<form>
      <label>Name *</label><input type="text" name="n" required maxlength="80">
      <label>Statement</label><textarea maxlength="600"></textarea>
      <label>Discipline</label><select aria-required="true"><option>Painting</option><option>Video &amp; sound</option></select>
      <input type="checkbox" id="c"><label for="c">I accept the fee</label>
      <input type="file" accept=".pdf"><input type="email" name="e"><input name="x">
      <input type="hidden" name="token" value="SECRET"></form>`)!;
    expect(t).toContain("Name * [short answer, max 80 characters, required]");
    expect(t).toContain("[long answer, max 600 characters]");
    expect(t).toContain("[choose from, required:]");
    expect(t).toContain("· Video & sound");
    expect(t).toContain("[tick] I accept the fee");
    expect(t).toContain("[file upload: .pdf]");
    expect(t).not.toContain("SECRET");
  });
});

describe("decode", () => {
  it("leaves a broken numeric entity as written instead of throwing", () => {
    expect(() => applyLinks('<a href="/apply/">Apply &#99999999; &#x110000;</a>', "https://a.org/x/")).not.toThrow();
  });
});

describe("applyLinks", () => {
  const base = "https://res.example.org/apply/programs/";
  it("[caso:glogauair-online] puts the button before the menu's link back to the section, and leaves the page itself out", () => {
    // GlogauAIR's programs page: the menu says APPLY (/apply/), the button says APPLY NOW (the form)
    const html = '<a href="/apply/">APPLY</a><a href="/apply/application-form/">sign up for notifications</a><a href="/apply/programs/">Apply</a><a href="/apply/on-line-application/">APPLY NOW</a>';
    expect(applyLinks(html, base)).toEqual(["https://res.example.org/apply/on-line-application/", "https://res.example.org/apply/application-form/", "https://res.example.org/apply/"]);
  });
  it("prefers the same site, and keeps another site's form", () => {
    expect(applyLinks('<a href="https://forms.example.com/x">Application</a><a href="/apply/form/">Apply</a>', base)[0]).toBe("https://res.example.org/apply/form/");
    expect(applyLinks('<a href="https://forms.example.com/x">Bewerbung</a>', base)).toEqual(["https://forms.example.com/x"]);
  });
  it("ignores anchors and mail links", () => {
    expect(applyLinks('<a href="#apply">Apply</a><a href="mailto:a@b.c">apply</a>', base)).toEqual([]);
  });
});
