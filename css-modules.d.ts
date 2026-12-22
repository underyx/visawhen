// What an import of a style file gives, as Bun's bundler makes it

declare module "*.css";

/** The names of the file's classes */
declare module "*.module.css" {
  const classes: Record<string, string>;
  export default classes;
}
