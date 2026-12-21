/* =========================================================
   AVEN ENGLISH – YOUR SETTINGS
   This is the only file you need to edit to connect your
   PayPal, booking calendar and social media.
   Paste each value between the quote marks.
   ========================================================= */

const AVEN_LINKS = {
  // Supabase (student accounts). These two values are PUBLIC and safe here.
  // NEVER paste the secret / service_role key or the database password into this file.
  supabaseUrl: "https://abwqbilpdewplzbyursd.supabase.co",
  supabaseKey: "sb_publishable_7H1gu3oxfJf3kV7BBj8JGg_B7XyK3YY",

  // Your PayPal.me username only (e.g. for paypal.me/AvenEnglish write "AvenEnglish")
  paypalMe: "LyudmilaKhumalo",

  // Paystack: your PUBLIC key (starts with pk_live_ or pk_test_). Never paste the secret key here.
  paystackKey: "",

  // How many rand to charge per US dollar for Paystack card payments (e.g. 18.50)
  usdToZar: "",

  // Your Cal.com booking links, one per lesson length (e.g. "avenenglish/60min").
  // Write only the part after cal.com/
  calTrial: "nozizwe-khumalo-akhbhr/trial-lesson",
  cal30: "nozizwe-khumalo-akhbhr/30min",
  cal45: "nozizwe-khumalo-akhbhr/45min",
  cal60: "nozizwe-khumalo-akhbhr/lesson",

  // Social media
  whatsapp:  "https://wa.me/27739653693",
  tiktok:    "https://www.tiktok.com/@aven.english",
  x:         "https://x.com/AvenEnglish",
  instagram: "https://www.instagram.com/avenenglish",
  facebook:  "https://www.facebook.com/share/1D7pB4k5sF/",
  linkedin:  ""
};

/* Any link that is still empty sends people to the Contact
   page instead, so nothing on the site is ever broken.
   Prices live on the Book and Programs pages themselves
   (look for data-price="..." in book.html and programs.html). */
