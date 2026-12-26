// Booking settings: open days, booked dates, pricing and where requests go.
window.BILDABAR_BOOKING = {
  // Days of the week people can book. 0 = Sunday, 1 = Monday ... 6 = Saturday.
  // To open every day, use [0, 1, 2, 3, 4, 5, 6].
  openDays: [6, 0, 1],

  // Dates that are taken, as 'YYYY-MM-DD'. They show greyed out on the calendar.
  // Example: ['2027-06-12', '2027-06-19']
  bookedDates: [],

  // Pricing, in dollars. If you change these, also update the wording on
  // index.html, build.html and terms.html, which mention the same numbers.
  pricing: {
    base: 999,                 // base package
    includedGuests: 20,        // guests covered by the base package
    perExtraGuest: 45,         // each guest past that
    secondBartenderAfter: 50,  // more guests than this adds a second bartender
    secondBartender: 250,
    maxQuotedGuests: 100       // above this, no price: people are asked to call
  },

  // Web address from a form service (Formspree or similar) that accepts JSON.
  // While this is empty, the form opens the visitor's own email app instead.
  formEndpoint: 'https://formspree.io/f/mwlbawjw'
};
