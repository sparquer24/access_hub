// Routes that render full-bleed with their own chrome (marketing nav,
// auth split-screen), so the app header and footer stay out of the way.
const CHROMELESS_ROUTES = ['/', '/login', '/login-old', '/forgot-password'];

export const isChromelessRoute = (pathname) => CHROMELESS_ROUTES.includes(pathname);
