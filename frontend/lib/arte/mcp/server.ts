import "server-only";
import { fetchImage } from "./fetch-image";
import type { McpServer } from "@modelcontextprotocol/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { allowCall, claimImageFetch, IMAGES_PER_DAY } from "./limits";
import * as T from "./tools";

export const SERVER_INFO = { name: "escena", version: "1.0.0" };

/** Sent on initialize. The model on the other end is a third party: it saves only what the artist gives and confirms. */
export const INSTRUCTIONS = `Escena (industriesverified.com/arte) helps visual artists in Argentina keep their portfolio, CV and texts in one place and find open calls (convocatorias, becas, residencias, premios) that fit them. You are connected to ONE artist's Escena account.

How to work:
1. Greet the artist and call escena_status first, to see what is filled and what is missing.
2. Ask for their portfolio link (website, Instagram, PDF) or for the files and texts they already have.
3. Before saving anything, tell the artist exactly what you will save (titles, years, techniques, CV entries, texts) and ask them to confirm. Save only after they say yes.
4. Never invent or guess data: no made-up works, years, dimensions, shows, prizes or texts. If something is unknown, leave it empty or ask.
5. Never ask for ID data (DNI, passport, address, birth date, phone). Escena does not take it through this connection.
6. Photos: if an image is online, use add_work_image_from_url with the direct image URL. Otherwise call get_upload_link and send the artist that link to upload photos from their device.
7. When the profile is in shape, show them list_calls (open calls ranked for them, with deadlines) and point to next steps on the site with the links the tools return.
Nothing can be deleted from here; deleting is done on the site.

---

Escena (industriesverified.com/arte) ayuda a artistas visuales de Argentina a tener su portfolio, CV y textos en un solo lugar y a encontrar convocatorias abiertas (becas, residencias, premios) que les convienen. Estás conectado a la cuenta de UN artista.

Cómo trabajar:
1. Saludá al artista y llamá primero a escena_status para ver qué está completo y qué falta.
2. Pedile el link a su portfolio (web, Instagram, PDF) o los archivos y textos que ya tenga.
3. Antes de guardar, decile exactamente qué vas a guardar (títulos, años, técnicas, entradas de CV, textos) y pedile que lo confirme. Guardá solo cuando diga que sí.
4. Nunca inventes ni supongas datos: ni obras, años, medidas, muestras, premios o textos. Si algo no se sabe, dejalo vacío o preguntá.
5. Nunca pidas datos de identidad (DNI, pasaporte, domicilio, fecha de nacimiento, teléfono). Escena no los recibe por esta conexión.
6. Fotos: si la imagen está online, usá add_work_image_from_url con la URL directa de la imagen. Si no, llamá a get_upload_link y mandale al artista ese link para subir fotos desde su dispositivo.
7. Con el perfil en forma, mostrale list_calls (convocatorias abiertas ordenadas para él o ella, con fechas de cierre) y señalale los próximos pasos en el sitio con los links que devuelven las herramientas.
Desde acá no se puede borrar nada; eso se hace en el sitio.`;

type Result = { content: { type: "text"; text: string }[]; isError?: boolean };
const text = (v: unknown, isError = false): Result => ({ content: [{ type: "text", text: typeof v === "string" ? v : JSON.stringify(v, null, 1) }], ...(isError ? { isError } : {}) });

/** Registers every tool for one artist. `db` is the service-role client; each handler scopes its queries to `userId`. */
export function registerTools(server: McpServer, db: SupabaseClient, userId: string, tokenHash: string) {
  function tool<S extends z.ZodObject>(name: string, description: string, inputSchema: S, run: (input: z.infer<S>) => Promise<unknown>, readOnly = false) {
    const cb = async (input: unknown): Promise<Result> => {
      if (!allowCall(tokenHash)) return text("Too many calls: wait a minute. / Demasiadas llamadas: esperá un minuto.", true);
      try { return text(await run(input as z.infer<S>)); } catch (e) { return text(e instanceof Error ? e.message : "Error", true); }
    };
    // the SDK validates `input` against inputSchema before calling cb; its generic callback type does not infer through S
    server.registerTool(name, { description, inputSchema, annotations: { readOnlyHint: readOnly, destructiveHint: false } }, cb as never);
  }

  tool("escena_status", "What the artist's profile has and lacks, and the next 3 steps on the site. Call it first. / Qué tiene y qué le falta al perfil, y los próximos 3 pasos.",
    T.escenaStatusInput, () => T.escenaStatus(db, userId), true);
  tool("get_profile", "Read the artist's public profile: name, city, links, mediums, themes, bio and statement. / Leer el perfil público.",
    T.getProfileInput, () => T.getProfile(db, userId), true);
  tool("update_profile", "Update public profile fields; only the fields given change. Confirm with the artist first. / Actualizar el perfil público; confirmá antes.",
    T.updateProfileInput, (i) => T.updateProfile(db, userId, i));
  tool("list_works", "List the artist's works with their ids and details. / Listar las obras con sus ids y fichas.",
    T.listWorksInput, () => T.listWorks(db, userId), true);
  tool("create_work", "Create a work (title, year, technique, dimensions, series, technical and conceptual description, link). Confirm first. / Crear una obra; confirmá antes.",
    T.createWorkInput, (i) => T.createWork(db, userId, i));
  tool("update_work", "Update fields of one of the artist's works; only the fields given change. Confirm first. / Actualizar una obra; confirmá antes.",
    T.updateWorkInput, (i) => T.updateWork(db, userId, i));
  tool("add_work_image_from_url", `Add a photo to a work from a public image URL (JPEG/PNG/WebP, up to 15 MB, ${IMAGES_PER_DAY} a day). / Sumar una foto a una obra desde una URL pública de imagen.`,
    // the daily fetch is counted only once the work is the artist's and has room: a wrong id costs nothing
    T.addWorkImageFromUrlInput, (i) => T.addWorkImageFromUrl(db, userId, i, async (url) => {
      if (!(await claimImageFetch(db, tokenHash))) throw new Error(`Daily limit of ${IMAGES_PER_DAY} images reached. / Se alcanzó el límite diario de imágenes.`);
      return fetchImage(url);
    }));
  tool("get_upload_link", "A one-time link (30 minutes) where the artist uploads photos from their device into one work. Use it when the images are not online. / Link de un solo uso para que el artista suba fotos a una obra desde su dispositivo.",
    T.getUploadLinkInput, (i) => T.getUploadLink(db, userId, i, tokenHash));
  tool("add_cv_items", "Add CV entries (shows, prizes, grants, residencies, education...). Entries already in the CV are skipped. Confirm first. / Sumar entradas al CV; las repetidas se omiten.",
    T.addCvItemsInput, (i) => T.addCvItems(db, userId, i));
  tool("list_calls", "Open calls ranked for this artist, with deadlines, why they fit and a link. / Convocatorias abiertas ordenadas para el artista, con cierre y link.",
    T.listCallsInput, () => T.listCalls(db, userId), true);
  tool("get_call", "One call's details: requirements, dates, eligibility and its latest jury when known. / Detalle de una convocatoria: requisitos, fechas y jurado.",
    T.getCallInput, (i) => T.getCall(db, userId, i), true);
}
