import math
from mathutils import Vector


def rider_assets(mesh, box):
    def shell(name, rings, color, folds=0, samples=32, roughness=.82):
        points = []
        for j, (y, x, z, width, depth) in enumerate(rings):
            for i in range(samples):
                a = i * math.tau / samples
                r = 1 + folds * (math.sin(5 * a + j * 1.9) * .65 + math.sin(9 * a - j * 2.1) * .35)
                points.append((x + math.cos(a) * width * r, y, z + math.sin(a) * depth * r))
        faces = [tuple(range(samples - 1, -1, -1))]
        for j in range(len(rings) - 1):
            for i in range(samples):
                a = j * samples + i
                b = j * samples + (i + 1) % samples
                faces.append((a, b, b + samples, a + samples))
        faces.append(tuple(range(len(points) - samples, len(points))))
        return mesh(name, points, [tuple(reversed(f)) for f in faces], color, 0,
                    roughness=roughness, fabric=folds > 0)

    def seam(name, coordinates, radius, color, roughness=.7):
        points = []
        ring = 8
        path = [Vector(point) for point in coordinates]
        for i, point in enumerate(path):
            tangent = (path[min(i+1, len(path)-1)] - path[max(0, i-1)]).normalized()
            side = tangent.cross(Vector((0, 0, 1))).normalized()
            if side.length < .1:
                side = tangent.cross(Vector((1, 0, 0))).normalized()
            up = side.cross(tangent)
            for j in range(ring):
                angle = j * math.tau / ring
                points.append(tuple(point + radius * (math.cos(angle) * side + math.sin(angle) * up)))
        faces = []
        for i in range(len(path) - 1):
            for j in range(ring):
                a = i * ring + j
                b = i * ring + (j + 1) % ring
                faces.append((a, a + ring, b + ring, b))
        return mesh(name, points, faces, color, 0, roughness=roughness, fabric=roughness > .75)

    shell_blue = "#278aaa"
    yoke = "#19374a"
    lining = "#273545"
    webbing = "#495b69"
    zipper = "#183345"
    accent = "#f6a459"
    fabric_slate = "#333a47"
    torso = [
        shell("Shaped freeride shell", [
            (-.378, 0, .033, .148, .110), (-.350, 0, .028, .178, .132),
            (-.28, 0, .016, .195, .138), (-.18, 0, .013, .185, .137),
            (-.10, 0, .010, .185, .138), (-.02, 0, 0, .209, .148),
            (.055, 0, -.009, .222, .151), (.125, 0, -.005, .229, .150),
            (.174, 0, .002, .220, .140), (.218, 0, .009, .173, .125),
            (.250, 0, .013, .117, .096), (.262, 0, .021, .092, .081)],
            shell_blue, .031),
        shell("Ripstop shoulder yoke", [
            (.107,0,-.005,.233,.153),(.145,0,-.003,.235,.153),
            (.183,0,.002,.221,.147),(.220,0,.009,.181,.135),
            (.254,0,.013,.121,.105),(.268,0,.017,.090,.086)], yoke, .021),
        shell("Raised shell collar", [
            (.214, 0, -.010, .094, .083), (.25, 0, -.019, .105, .088),
            (.290, 0, -.021, .107, .088), (.302, 0, -.025, .096, .078)],
            yoke, .025),
        shell("Storm collar lining", [
            (.267, 0, -.017, .104, .086), (.296, 0, -.020, .107, .089),
            (.308, 0, -.024, .094, .078)], "#4a7185", .016),
        shell("Stowed storm hood", [
            (.136,0,.117,.092,.046),(.164,0,.137,.137,.062),
            (.206,0,.133,.134,.067),(.247,0,.111,.110,.048),
            (.281,0,.093,.076,.031)], "#214e65", .041),
        seam("Waterproof front zip", [(0,-.291,-.116),(0,-.18,-.123),(0,-.061,-.146),
                                    (0,.05,-.165),(0,.163,-.145),(0,.254,-.100)], .005, zipper),
        box("Zipper pull", (.015,.105,-.155), (.019,.037,.013), accent, .004),
        seam("Left chest pocket", [(-.091,.112,-.144),(-.111,.080,-.156),(-.116,.019,-.150),
                                  (-.107,-.035,-.130)], .006, zipper),
        seam("Right hand pocket", [(.148,-.071,-.113),(.142,-.122,-.108),(.128,-.176,-.097),
                                  (.123,-.229,-.096)], .006, zipper),
        shell("Dropped storm hem", [
            (-.380,0,.033,.147,.110),(-.359,0,.030,.173,.131),
            (-.343,0,.027,.181,.134)], "#22566d", .018),
        shell("Low-profile avalanche pack", [
            (-.271,0,.159,.076,.035),(-.236,0,.177,.109,.056),
            (-.17,0,.191,.127,.072),(-.086,0,.196,.132,.074),
            (.005,0,.192,.125,.075),(.072,0,.184,.110,.067),
            (.122,0,.168,.094,.049),(.148,0,.158,.048,.032)], lining, .028),
        shell("Reinforced pack panel", [
            (-.242,0,.216,.069,.022),(-.194,0,.234,.094,.023),
            (-.113,0,.250,.103,.024),(-.018,0,.253,.105,.021),
            (.057,0,.236,.086,.026),(.098,0,.213,.057,.021)], "#3c5063", .015),
        seam("Reflective pack emblem", [(-.044,.023,.271),(-.020,.054,.266),
             (0,.033,.270),(.019,.049,.267),(.038,.023,.271)], .0046, "#dfe9ed"),
        seam("Top grab loop", [(-.037,.127,.172),(-.030,.163,.172),(0,.175,.173),
                               (.030,.163,.172),(.037,.127,.172)], .007, webbing),
        seam("Pack zipper", [(-.102,-.188,.231),(-.119,-.092,.232),(-.112,.007,.232),
                            (-.077,.080,.239),(-.020,.108,.229),(.044,.102,.225)], .004, "#879eab"),
        box("Pack zipper pull", (-.100,-.177,.234), (.014,.033,.008), accent, .003),
    ]
    head = [
        shell("Insulated face mask", [
            (.281,0,-.039,.077,.065),(.303,0,-.057,.091,.089),
            (.351,0,-.065,.104,.105),(.396,0,-.060,.106,.096),
            (.455,0,-.056,.093,.082)],
            "#273335", .028, 28),
        shell("Matte freeride helmet", [
            (.379,0,.005,.104,.113),(.407,0,.002,.122,.133),(.444,0,-.002,.131,.145),
            (.483,0,-.007,.124,.146),(.525,0,-.010,.106,.123),
            (.555,0,-.015,.068,.076),(.566,0,-.015,.021,.026)],
            "#da642e", samples=40, roughness=.46),
        shell("Molded helmet bumper", [
            (.376,0,.011,.103,.111),(.395,0,.009,.117,.131),
            (.415,0,.002,.127,.140)], "#25323f", samples=36, roughness=.52),
        shell("Wrapped goggle strap", [
            (.408,0,.004,.129,.146),(.430,0,.002,.134,.151),
            (.446,0,-.002,.134,.147)], "#273440", samples=36),
        box("Helmet strap clasp", (0,.427,.151), (.059,.033,.021), "#586671", .006),
        box("Helmet reflector", (0,.476,.140), (.064,.012,.011), "#f2e3ce", .005),
    ]
    for side in (-1, 1):
        torso.extend([
            seam("Pack edge binding",
                 [(side*.080,-.232,.222),(side*.112,-.172,.237),(side*.121,-.090,.241),
                  (side*.116,-.004,.237),(side*.097,.059,.227)], .0035, "#728897"),
            seam("Shoulder harness",
                 [(side*.075,.105,.195),(side*.104,.221,.089),(side*.137,.204,-.061),
                  (side*.145,.132,-.126),(side*.136,.019,-.144),(side*.139,-.130,-.095)], .014, lining, .84),
            seam("Pack compression webbing",
                 [(side*.111,-.209,.195),(side*.093,-.186,.254),(side*.044,-.172,.269)], .008, webbing, .85),
            box("Compression tab", (side*.051,-.175,.271), (.024,.022,.011), accent, .004),
            seam("Shoulder seam",
                 [(side*.093,.111,.138),(side*.158,.112,.111),(side*.216,.119,.057),
                  (side*.232,.125,-.010),(side*.211,.135,-.073)], .003, "#5595ac", .86),
            seam("Shell side panel",
                 [(side*.173,-.290,.060),(side*.179,-.212,.051),(side*.180,-.112,.018),
                  (side*.208,-.027,.026),(side*.218,.090,.028)], .0036, "#19566f", .91),
        ])
        head.append(seam("Helmet exhaust vent",
                         [(side*.044,.537,.072),(side*.060,.523,.084),(side*.073,.504,.101),
                          (side*.086,.485,.110)], .007, "#3e3030", .49))

    lens_outline = []
    for i in range(36):
        a = i * math.tau / 36
        xx = math.cos(a) * .115
        yy = .406 + math.sin(a) * .047
        zz = -.166 - .042 * (1 - (xx / .118) ** 2)
        lens_outline.append((xx, yy, zz))
    head.append(seam("Goggle frame", lens_outline + [lens_outline[0]], .012, "#202c31", .39))
    head.append(mesh("Curved smoke-blue goggle lens", [(0,.406,-.228)] + lens_outline,
                     [(0,(i+1)%36+1,i+1) for i in range(36)], "#547f96", 0, roughness=.19, metalness=.48))
    for piece in head:
        for coord in range(1, len(piece["positions"]), 3):
            piece["positions"][coord] = round(piece["positions"][coord] - .31, 5)

    upper_arm = [shell("Sculpted shell sleeve", [
        (-.58,0,.007,.063,.060),(-.47,0,.011,.075,.065),(-.30,0,.016,.077,.070),
        (-.12,0,.010,.085,.075),(.063,0,.012,.083,.076),(.24,0,.012,.079,.075),
        (.403,0,.005,.086,.080),(.50,0,.005,.062,.062)],
        shell_blue, .042, 24), shell("Shoulder reinforcement", [
        (.124,0,.011,.085,.079),(.240,0,.013,.087,.080),(.402,0,.005,.090,.083),
        (.512,0,.005,.064,.064)], yoke, .024, 24)]
    forearm = [shell("Jointed sleeve and cuff", [
        (-.53,0,.0,.052,.049),(-.44,0,.0,.055,.053),(-.36,0,.0,.057,.056),
        (-.20,0,.002,.067,.063),(-.02,0,.009,.074,.062),(.20,0,.008,.076,.067),
        (.38,0,.009,.074,.070),(.59,0,.010,.064,.064)],
        shell_blue, .050, 24), shell("Velcro cuff tab", [
        (-.48,0,.0,.057,.053),(-.40,0,.0,.059,.051),(-.35,0,.0,.058,.051)],
        yoke, .014, 20), seam("Sleeve pocket zipper", [(.027,.262,.071),(.038,.093,.062),
        (.030,-.170,.060)], .004, zipper), box("Sleeve zipper pull", (.029,.230,.075),
        (.015,.058,.013), accent, .004)]
    upper_leg = [shell("Gusseted trouser leg", [
        (-.54,0,-.006,.084,.080),(-.39,0,-.008,.090,.082),(-.20,0,-.002,.098,.087),
        (.04,0,.003,.105,.094),(.26,0,.007,.107,.099),(.47,0,.011,.107,.101),
        (.55,0,.010,.088,.091)], fabric_slate, .053, 24)]
    shin = [shell("Articulated cuff and knee", [
        (-.52,0,-.001,.069,.062),(-.37,0,.005,.072,.064),(-.23,0,.003,.070,.062),
        (-.04,0,.0,.073,.065),(.16,0,-.008,.079,.069),(.32,0,-.015,.088,.079),
        (.49,0,-.011,.086,.079),(.56,0,-.009,.080,.072)], fabric_slate, .053, 24),
        seam("Taped cuff seam", [(.042,-.44,.050),(.046,-.17,.052),(.052,.065,.052)],
             .004, "#505969")]
    gloves = [
        shell("Insulated glove leather", [
            (-.081,0,0,.037,.034),(-.064,0,-.001,.048,.043),
            (-.028,0,.002,.051,.041),(.022,0,.003,.052,.041),(.064,0,.003,.044,.039)],
            "#414750", .039, 20),
        shell("Glove thumb", [(-.037,.036,-.015,.020,.022),(-.001,.043,-.011,.023,.022),
                             (.033,.024,-.01,.017,.019)], "#293341", .036, 16),
    ]
    boot = [
        box("Molded lugged sole", (0,-.061,-.024), (.107,.029,.275), "#243134", .012),
        shell("Molded boot shell", [
            (-.061,0,-.022,.052,.129),(-.037,0,-.027,.055,.129),(-.015,0,-.022,.055,.115),
            (.013,0,.003,.054,.086),(.042,0,.027,.047,.064),(.082,0,.038,.050,.055),
            (.104,0,.042,.045,.048)], "#3c494c", samples=28, roughness=.42),
        shell("Boot cuff liner", [
            (.055,0,.036,.048,.057),(.085,0,.040,.054,.056),(.117,0,.045,.049,.050)],
            "#293436", .028, 24),
    ]
    for z in (.022, -.041, -.101):
        boot.append(seam("Boot buckle", [(-.045,.010,z),(-.027,.045,z),(.019,.048,z),(.043,.016,z)],
                         .006, "#aab8b8", .39))
        boot.append(box("Buckle catch", (.038,.029,z), (.036,.018,.026), "#ce774b", .004))
    softboot = [
        box("Snowboard boot rubber outsole", (0,-.059,-.023), (.119,.026,.286), "#232b29", .013),
        shell("Soft snowboard boot upper", [
            (-.053,0,-.021,.053,.129),(-.031,0,-.031,.057,.124),
            (-.004,0,-.035,.057,.116),(.018,0,-.005,.056,.089),(.041,0,.017,.049,.078),
            (.073,0,.026,.049,.067),(.106,0,.035,.049,.062),(.128,0,.039,.047,.054)],
            "#4a4b53", .025, 28),
        shell("Padded snowboard cuff", [
            (.080,0,.038,.048,.061),(.099,0,.039,.051,.062),
            (.123,0,.042,.050,.054),(.138,0,.047,.043,.048)], "#262d3a", .040, 24),
        seam("Heel pull", [(-.023,.108,.086),(-.020,.144,.091),(0,.153,.094),
                           (.022,.142,.091),(.021,.108,.084)], .006, accent, .84),
    ]
    for z,y in [(-.10,.007),(-.078,.018),(-.058,.033),(-.043,.049),(-.029,.068)]:
        softboot.append(seam("Snowboard boot lace", [(-.038,y-.016,z),(-.016,y+.008,z-.005),
                         (.017,y+.010,z),(.037,y-.015,z+.008)], .004, "#b6aa91"))
    return {"torso": torso, "head": head, "upperArm": upper_arm, "forearm": forearm, "upperLeg": upper_leg,
            "shin": shin, "glove": gloves, "boot": boot, "softboot": softboot}
