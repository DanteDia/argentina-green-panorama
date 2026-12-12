// The words a theme read in someone's posts may be made of to appear on their public page. A theme about gender, sexuality, religion,
// health, politics, origin or family loss reads there as a statement about the person, and a list of forbidden words always misses some:
// so a theme with any word outside this list stays hidden. Chosen by hand on 2026-12-12 from the words used in at least 4 profiles.
// Add a word only if no theme built with it could say something private about its author. Without accents, lowercase.
export const THEME_WORDS = new Set(`
abejas abstraccion accion acompanamiento acumulacion afectiva afectivo afectivos afecto afectos agua aire aires alegria alimentaria alimentos ambiental ambientales ambiente amistad amistades amor
anatomia animal animales antropoceno arboles archivo archivos argentina argentino argentinos armas armonia arqueologia arquitectonicos arquitectura arquitecturas arroyo arte artes artesania artificial
artista artistas artistica artisticas artistico astronomia atardecer atencion atmosfera ausencia autogestion autoria autorrepresentacion autorretrato autos aves azar baile barrial barrio belleza
bestiario bibliotecas bichos bordes borges bosque bosques botanica buenos busqueda caballo caballos cabello cabezas caida calaveras calle cambio caminos campo caos capas carnaval carne cartografia
cartografias casa casas catastrofe celebracion ceramica chaqueno ciclos cielo cielos ciencia cine circo circuitos circulo circulos cisnes ciudad clasica clasico clima climatica climatico cocina
colaboracion colapso coleccion colecciones coleccionismo colectiva colectivas colectivo color comercio comida como comunicacion comunidad con conciertos conocimiento conservacion constelaciones
construccion consumo contacto contaminacion contemplacion contemporanea contemporaneo contexto contracultura conversacion copia corazones cordobesa coreografia corporal cosmos cotidiana cotidianas
cotidiano cotidianos creacion creativo crecimiento criaturas critica cruce cruces cuantica cuerpo cuerpos cuevas cuidado cultura cultural culturales curatorial danza datos de deformacion del delta
deriva desamor descanso descarte descomposicion desde desgaste desintegracion desnudo desnudos desplazamiento destruccion dialogo diario dibujo digital digitales dinero diseno dispositivo docencia
documento domestica domesticas domestico domesticos drama e ecologia ecologias ecologica economia economica ecosistemas edicion editorial educacion el electronica elementos emocion emocional emociones
en encontrados encuentro energia ensenanza ensonacion entorno entre equilibrio escaleras escena escenas escombros escritura escucha escuela escultura espacio espacios especies espectaculo espectador
espejos espera estetica estrellas estructura estructuras estudios expansion experiencia experimental exposiciones extincion extraccion extranamiento fachadas familia familiar familiares fantasia
fantasmas fantasticas fantasticos fauna ferias ficcion fiesta figura figuras filosofia finitud fisica flora floreros flores fluidos folklore forma formacion formas fotografia fotografica fragilidad
fragmentacion fragmentado fragmentos frontera fronteras frutas fuego futbol futuro futuros galerias gastronomia gatos geografia geologia geologico geometria geometricas gestion gesto gestos giras
girasoles glaciares global gotico guerra habitar habitat herramientas hibridas hibridos historia historias historica historico hogar hojas hongos horizonte huella huellas huesos humana humanas humano
humanos humedales humor iconografia ilusion imagen imagenes imaginacion imaginaria imaginarias imaginario imaginarios imagineria impermanencia incendios incertidumbre inconsciente independiente
independientes indumentaria industria industrial inestabilidad inestable infancia infancias infraestructuras insectos institucional inteligencia intercambio interdependencia interespecie interferencia
interior interiores internet intimidad intimo introspeccion investigacion invisible invisibles jardin jardines jarrones juego juegos juventud la laberinto las latinoamerica latinoamericana
latinoamericanas latinoamericano lectura lengua lenguaje libros limite limites linea literatura litoral llanura lo local locales los lugar lugares luna luz mano manos mapas maquina maquinas mar
maradona marcas marinos mariposas mas mascaras mascotas materia material materiales materialidad materialismo medicion medio medios melancolia memento memoria mercado mesa metafora metamorfosis
micelio miedo minerales mineria mirada misterio miticas mito mitologia mitos mobiliario moda moderna modernismo monstruos monstruosidad montana montanas monte monumentos mori motivo motivos movimiento
muerta muertas muerte multitudes mundo mundos munecas muros museo museos musica musical musicales musicos mutacion natural naturales naturaleza naturalezas niebla ninos noche nocturna nocturno
nocturnos nostalgia nubes o objeto objetos obra observacion obsolescencia oceano oficio oficios ojos olas olvido opacidad orden organicas organico organismos organos ornamento oscuridad paisaje
paisajes pajaros palabra pampeano pantallas para parana parques participacion pasado paso patagonia patagonico patron patrones payasos paz pedagogia pelo pensamiento percepcion perdida performance
perros personajes personal personales perspectiva piedra piedras piel pintura plantas playa pliegue poesia poetica poeticas pop popular por portales portena posibles posthumanismo practica practicas
premios presencia presencias proceso procesos produccion profundo proteccion protectores publica publicaciones publico puertas punk que ramas ramos realidad reciclaje recoleccion reconstruccion
recorridos recuerdo recuerdos recuperacion recursos redes referencia reflejo reflejos refugio regeneracion registro relacion relaciones relato relatos renacimiento reparacion repeticion representacion
residencias residuos restos retrato retratos reutilizacion revistas rio rioplatense rios ritual rituales rocas ropa rosa rosario rosas rostro rostros ruido ruina ruinas ruptura rural saberes selva
semillas senales sensibilidad sensible seres serie signos silencio sillas simbiosis simbolica simbolicos simbolismo simbologia simbolos sin siniestro sirenas sistemas sobre social sociales sol soledad
solidaridad sombra sombras sonido sonoro subjetividad sueno suenos superficies supervivencia sustentabilidad tacto taller talleres tango teatrales teatro tecnologia tecnologico tecnologicos tejido
tension teoria ternura territorio territorios textil textiles texto texturas tiempo tierra torres trabajo tradicion traduccion trama tramas transformacion transitoriedad transmision transporte
trascendencia tropical tucuman tucumano turismo under universidad universo urbana urbanas urbano urbanos vacio valles valor vegetacion vegetal vegetales velas ventanas verano verdad vestimenta
vestuario viaje viajes vibracion vida videojuegos viento vigilancia vinculo vinculos visual visuales vivo vivos voz y
`.trim().split(/\s+/));
