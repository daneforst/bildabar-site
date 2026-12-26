// Booking settings. This is the only file to edit for scheduling.
window.BILDABAR_BOOKING = {
  // Days of the week people can book. 0 = Sunday, 1 = Monday ... 6 = Saturday.
  // To open every day, use [0, 1, 2, 3, 4, 5, 6].
  openDays: [6, 0, 1],

  // Dates that are taken, as 'YYYY-MM-DD'. They show greyed out on the calendar.
  // Example: ['2027-06-12', '2027-06-19']
  bookedDates: [],

  // Web address from a form service (Formspree or similar) that accepts JSON.
  // While this is empty, the form opens the visitor's own email app instead.
  formEndpoint: 'https://formspree.io/f/mwlbawjw'
};
