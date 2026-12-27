# Countdowns

A mobile-friendly countdown web app: https://nzbrit.github.io/countdown/

Give it a title, date and time and it finds a background picture on Wikimedia Commons.
Countdowns are saved only in your browser. There is no login or server, so clearing
browser data deletes them.

On iPhone, add the app to your home screen before creating countdowns, because the home
screen app and Safari keep separate storage. Safari may also delete saved countdowns if you
don't visit for about a week.

## Development

Plain HTML, CSS and JavaScript, with no build step or dependencies.

    npm test                       # run the tests (Node 24)
    python3 -m http.server 8000    # then open http://localhost:8000
