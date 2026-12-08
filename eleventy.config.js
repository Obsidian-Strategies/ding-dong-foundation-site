// Eleventy config. Input: src/, output: _site/.
// PATH_PREFIX is set by the GitHub Pages workflow (project-site subpath); Railway serves from "/".
module.exports = function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy("src/css");
  eleventyConfig.addPassthroughCopy("src/js");
  eleventyConfig.addPassthroughCopy("src/uploads");
  eleventyConfig.addPassthroughCopy("src/audio");
  eleventyConfig.addPassthroughCopy("src/fonts");
  eleventyConfig.addPassthroughCopy("src/favicon.svg");

  // Local preview only (--serve). When a file changes, reload the open page in full. The
  // default patches the open page in place and does not run its script again, which undid
  // everything the script sets up: the questions spilled all eight answers open with an empty
  // panel, the drifting prayers and the fitted Home verses stood still (Rogan, 2026-12-08:
  // "the faq looks disgusting now"). Nothing here reaches the built site.
  eleventyConfig.setServerOptions({ domDiff: false });

  return {
    dir: { input: "src", output: "_site", includes: "_includes" },
    pathPrefix: process.env.PATH_PREFIX || "/",
    htmlTemplateEngine: "njk",
    markdownTemplateEngine: "njk",
  };
};
