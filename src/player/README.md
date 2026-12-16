# Stillwater golfer assets

The fitted head and material maps derive from [Human Head by Grab3D](https://grab3d.com/models/anatomy/human-head/) under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The game applies its own lighting, eye and stubble treatment, cap and neck blend. The existing joint solver animates the player. Blender is only needed to edit the original study.

- **face.bin** contains a little-endian vertex count and index count as two unsigned 32-bit integers. The arrays follow in order. Position uses three signed 16-bit values per vertex in units of 0.005 mm. Texture coordinates use two normalized unsigned 16-bit values per vertex. Triangle indices use unsigned 16-bit values. Normals use three normalized signed bytes per vertex. The mesh has 39,469 vertices and 42,000 triangles.
- **complexion.jpg** supplies the color map. **relief.jpg** supplies tangent-space detail. Both use the UV orientation from the Blender export.
- **patterns.json** stores one Base64 string per panel. The first byte per vertex is a signed offset in units of 0.1 mm. All offsets precede the RGB triples. The combined hands and glove only use the color triples. The panel data follows the mesh vertex order in the game. Refit the affected panel if changing its vertex order or resolution.

Run `npm run build` at the game root to embed the assets. The renderer keeps the head geometry static and updates the neck endpoints in the vertex shader. Fabric offsets follow the current surface normal on each frame.
