// Sets webpack's public path at runtime from the root path the Go server
// renders into index.html.
//
// The build is made with the placeholder public path "/[[.RootPath]]/" (see
// "homepage" in package.json), and the server only templates index.html. So
// any asset URL webpack generates inside the JS bundle (fonts, for example)
// would otherwise keep the literal placeholder and fail to load.
//
// Import this module before any other module that imports an asset file.
// It reads window.FLAG_ROOT_PATH directly because parseFlagsUnderWindow has
// not run yet when the import graph is evaluated.
const rootPath =
  window.FLAG_ROOT_PATH === undefined ? "" : window.FLAG_ROOT_PATH;

__webpack_public_path__ = `${rootPath}/`;

export {};
