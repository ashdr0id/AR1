/* ============================================================
   ARL — content file
   Edit this file to change names, add books and add chapters.
   Nothing else needs to change.

   ADD A CHAPTER: copy a { title: ..., text: `...` } block inside a
   book's "chapters" list, add a comma, paste. Leave an empty line
   between paragraphs.

   ADD A BOOK: copy a whole { id: ... } block and give it a new id
   (lowercase letters, numbers and hyphens only).

   YOUR OWN COVER ART:
     1. Save the cover as a .jpg or .png (portrait, about 600 x 900).
     2. Put it in the "covers" folder (on GitHub: open the covers
        folder -> Add file -> Upload files).
     3. In the book below, set:  cover: "covers/your-file-name.jpg"

   status: "writing" (ongoing) | "finished" | "soon" (Coming soon shelf)
   genre:  anything — each genre becomes a filter button automatically
   cover:  "covers/my-cover.jpg"  (your art)
           or colors { c1: "#hex", c2: "#hex", mark: "☾" } (auto cover)
   ============================================================ */

window.LIBRARY = {
  name: "ARL",
  author: "Alexander Rodriguez Luna",
  coverByline: "ARL",   // the "by ..." name printed on book covers
  tagline: "",   // optional short welcome line (shows in a speech bubble)
  about: "",     // optional "Meet the author" text

  // One labeled shelf per genre, in this order. Any genre a book uses is added too.
  genres: ["Action Thriller", "Fantasy", "Sci-fi", "Horror", "Mystery", "Romance"],
  shelfSize: 6,  // spots per shelf; empty spots show "Coming soon" books

  books: [
    {
      id: "the-saviour",
      title: "The Saviour",
      subtitle: "Book One",
      status: "writing",
      genre: "Action Thriller",
      cover: { c1: "#0f47af", c2: "#061a45", mark: "✦" },
      synopsis: "",
      chapters: [
        // Add chapters here, like this:
        // { title: "Chapter title", text: `First paragraph.

        // Second paragraph.` },
      ]
    }
  ]
};
