import bpy
import json
import math
import sys
from shape_rider import rider_assets

bpy.ops.wm.read_factory_settings(use_empty=True)


def export_mesh(name, points, faces, color, radius=.007, roughness=.63, metalness=0, fabric=False):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if radius:
        bevel = obj.modifiers.new("Rounded edges", "BEVEL")
        bevel.width = radius
        bevel.segments = 3
    bpy.context.view_layer.update()
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    result = evaluated.to_mesh()
    result.calc_loop_triangles()
    payload = {
        "color": color,
        "roughness": roughness,
        "metalness": metalness,
        "fabric": fabric,
        "positions": [round(float(axis), 5) for vert in result.vertices for axis in vert.co],
        "indices": [index for tri in result.loop_triangles for index in tri.vertices],
    }
    evaluated.to_mesh_clear()
    return payload


SKI_PROFILE = [
    (-.89, .015, .039), (-.86, .046, .029), (-.79, .060, .016),
    (-.62, .061, .006), (-.39, .053, .002), (-.11, .047, .004),
    (.18, .052, .002), (.42, .062, .001), (.60, .069, .006),
    (.70, .070, .020), (.80, .065, .043), (.89, .047, .077),
    (.95, .022, .105), (.975, .004, .115),
]
BOARD_PROFILE = [
    (-.84, .013, .105), (-.815, .077, .089), (-.77, .120, .064),
    (-.70, .145, .036), (-.59, .151, .012), (-.36, .141, .003),
    (-.03, .133, .004), (.30, .142, .002), (.56, .157, .009),
    (.68, .155, .031), (.76, .140, .058), (.82, .109, .085),
    (.87, .058, .113), (.885, .010, .125),
]
BOARD_STANCE = [
    {"x": .012 * side, "z": .274 * side, "yaw": math.radians(89 + side * 15)}
    for side in (-1, 1)
]


def deck_layer(profile, name, center, low, high, color):
    vertices = []
    for advance, width, lift in profile:
        z = -advance
        vertices.extend([
            (center-width, lift+low, z), (center+width, lift+low, z),
            (center-width, lift+high, z), (center+width, lift+high, z),
        ])
    faces = [(0, 2, 3, 1)]
    for i in range(0, len(vertices) - 4, 4):
        faces.extend([(i, i+1, i+5, i+4), (i+2, i+6, i+7, i+3),
                      (i, i+4, i+6, i+2), (i+1, i+3, i+7, i+5)])
    end = len(vertices) - 4
    faces.append((end, end+1, end+3, end+2))
    metal = "edge" in name.lower()
    return export_mesh(name, vertices, [tuple(reversed(face)) for face in faces], color, .001,
                       roughness=.26 if metal else .39, metalness=.62 if metal else 0)


def deck_graphic(profile, name, center, start, end, color, half_width=None, lift_over=.0245):
    vertices = []
    advances = [start] + [advance for advance, *_ in profile if start < advance < end] + [end]
    for advance in advances:
        for low, high in zip(profile, profile[1:]):
            if low[0] <= advance <= high[0]:
                blend = (advance - low[0]) / (high[0] - low[0])
                width = (low[1] + (high[1] - low[1]) * blend) - .003
                if half_width:
                    width = min(width, half_width)
                height = low[2] + (high[2] - low[2]) * blend + lift_over
                vertices.extend([(center-width, height, -advance), (center+width, height, -advance)])
                break
    faces = [(i, i+1, i+3, i+2) for i in range(0, len(vertices) - 2, 2)]
    return export_mesh(name, vertices, faces, color, 0, roughness=.40)


def deck_print(profile, type_name, center, start, end, half_width):
    ink = deck_graphic(profile, "Deck lettering", center, start, end, "#ffffff", half_width, .028)
    ink["decal"] = type_name
    ink["bounds"] = {"left": center-half_width, "right": center+half_width, "start": start, "end": end}
    return ink


def binding(name, center, size, color, radius=.007, yaw=0):
    x, y, z = center
    a, b, c = (dimension / 2 for dimension in size)
    sine, cosine = math.sin(yaw), math.cos(yaw)
    vertices = [(x+i*a*cosine+k*c*sine, y+j*b, z-i*a*sine+k*c*cosine)
                for k in (-1,1) for j in (-1,1) for i in (-1,1)]
    faces = [(0,2,3,1), (4,5,7,6), (0,1,5,4), (2,6,7,3), (0,4,6,2), (1,3,7,5)]
    return export_mesh(name, vertices, faces, color, radius)


def board_highback(center, yaw):
    x, z = center
    points = []
    rows = [(.056,.042,.100),(.080,.059,.111),(.120,.064,.119),
            (.177,.061,.122),(.220,.056,.119),(.246,.041,.111)]
    for y, wide, back in rows:
        for i in range(9):
            across = (i - 4) / 4
            dx = across * wide
            dz = back - .035 * across ** 2
            points.append((x+dx*math.cos(yaw)+dz*math.sin(yaw), y,
                           z-dx*math.sin(yaw)+dz*math.cos(yaw)))
    faces = []
    for level in range(5):
        for side in range(8):
            i = level * 9 + side
            if level in (2,3) and side in (3,4):
                continue
            faces.append((i,i+1,i+10,i+9))
    return export_mesh("Sculpted binding highback", points, faces, "#344e56", 0, roughness=.53)


def skis():
    pieces = []
    for center in (-.15, .15):
        pieces.extend([
            deck_layer(SKI_PROFILE, "Graphite base", center, 0, .005, "#192831"),
            deck_layer(SKI_PROFILE, "Steel edge", center, .005, .009, "#9eb8c1"),
            deck_layer(SKI_PROFILE, "Red sidewall", center, .009, .017, "#ad442e"),
            deck_layer(SKI_PROFILE, "Powder ski deck", center, .017, .023, "#e37348"),
            deck_graphic(SKI_PROFILE, "Ivory leading band", center, .505, .679, "#f0ebe0"),
            deck_graphic(SKI_PROFILE, "Black tip stripe", center, .679, .743, "#22313b"),
            deck_graphic(SKI_PROFILE, "Ivory tip", center, .743, .975, "#f0ebe0"),
            deck_graphic(SKI_PROFILE, "Black tail panel", center, -.89, -.63, "#23313d"),
            deck_print(SKI_PROFILE, "ski", center, .272, .543, .037),
            binding("Binding rail", (center, .035, .065), (.071, .022, .32), "#263643"),
            binding("Toe housing", (center, .069, -.125), (.087, .070, .081), "#202d39", .014),
            binding("Toe release cap", (center, .103, -.139), (.056, .016, .041), "#c7d7de"),
            binding("Toe wing", (center-.038, .070, -.096), (.019, .041, .070), "#84939a", .005),
            binding("Toe wing", (center+.038, .070, -.096), (.019, .041, .070), "#84939a", .005),
            binding("Heel housing", (center, .071, .223), (.087, .077, .081), "#263743", .013),
            binding("Heel release", (center, .113, .246), (.055, .016, .052), "#d46b43"),
            binding("Heel spring casing", (center,.076,.271), (.048,.047,.037), "#8f9da2", .006),
        ])
    return pieces


def snowboard():
    pieces = [
        deck_layer(BOARD_PROFILE, "Board base", 0, 0, .006, "#1d2a37"),
        deck_layer(BOARD_PROFILE, "Board edge", 0, .006, .009, "#adcbd1"),
        deck_layer(BOARD_PROFILE, "Teal board deck", 0, .009, .023, "#53ab9d"),
        deck_graphic(BOARD_PROFILE, "Dark nose band", 0, .563, .627, "#223745"),
        deck_graphic(BOARD_PROFILE, "Bone nose band", 0, .627, .703, "#f0e4ce"),
        deck_graphic(BOARD_PROFILE, "Dark tail", 0, -.84, -.708, "#223745"),
        deck_print(BOARD_PROFILE, "board", 0, .378, .666, .088),
    ]
    for foot in BOARD_STANCE:
        x, z, yaw = foot["x"], foot["z"], foot["yaw"]
        pieces.append(binding("Binding footbed", (x, .040, z), (.140, .025, .286),
                              "#253747", .015, yaw))
        pieces.append(binding("Binding strap", (x, .119, z), (.128, .025, .071),
                              "#526b70", .009, yaw))
        pieces.append(binding("Ratchet buckle", (x-.021, .130, z+.049),
                              (.044, .024, .039), "#a9b9b8", .007, yaw))
        pieces.append(board_highback((x, z), yaw))
    return pieces


gear = {"ski": skis(), "snowboard": snowboard(), "boardStance": BOARD_STANCE, **rider_assets(export_mesh, binding)}
with open(sys.argv[-1], "w", encoding="utf-8") as stream:
    json.dump(gear, stream, separators=(",", ":"))
