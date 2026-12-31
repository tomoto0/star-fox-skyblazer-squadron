// Release resources owned by a retiring model or terrain chunk. Textures,
// template meshes and Three's single Sprite quad outlive individual actors.
export function releaseTree(root, ownsRig = false) {
  const released = new Set();
  function release(resource) {
    if (!resource || resource.userData?.shared || released.has(resource)) return;
    released.add(resource);
    resource.dispose();
  }
  root.traverse(node => {
    // Instance matrices/colors and bone textures live outside BufferGeometry.
    if (node.isInstancedMesh) node.dispose();
    if (ownsRig && node.isSkinnedMesh) release(node.skeleton);
    if (!node.isSprite && !node.userData.shared) release(node.geometry);
    if (Array.isArray(node.material)) node.material.forEach(release);
    else release(node.material);
  });
}
