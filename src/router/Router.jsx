import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';

const RouterContext = createContext(null);
const RouteParamsContext = createContext({});

function matchPathPattern(pattern, pathname) {
  if (!pattern || pattern === '*') return {};
  const cleanPattern = pattern.replace(/\/+$/, '') || '/';
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  if (cleanPattern === cleanPath) return {};

  const pParts = cleanPattern.split('/');
  const aParts = cleanPath.split('/');
  if (pParts.length !== aParts.length) return null;

  const params = {};
  for (let i = 0; i < pParts.length; i++) {
    const pp = pParts[i];
    const ap = aParts[i];
    if (pp.startsWith(':')) {
      params[pp.slice(1)] = decodeURIComponent(ap);
    } else if (pp !== ap) {
      return null;
    }
  }
  return params;
}

export function BrowserRouter({ children }) {
  const [loc, setLoc] = useState(() => ({
    pathname: window.location.pathname,
    search: window.location.search,
    hash: window.location.hash
  }));

  useEffect(() => {
    const handlePop = () => {
      setLoc({
        pathname: window.location.pathname,
        search: window.location.search,
        hash: window.location.hash
      });
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  const navigate = useCallback((to, options = {}) => {
    if (typeof to === 'number') {
      window.history.go(to);
      return;
    }
    const url = new URL(to, window.location.origin);
    if (options.replace) {
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    } else {
      window.history.pushState({}, '', url.pathname + url.search + url.hash);
    }
    setLoc({
      pathname: url.pathname,
      search: url.search,
      hash: url.hash
    });
  }, []);

  const value = useMemo(() => ({ location: loc, navigate }), [loc, navigate]);
  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function Routes({ children }) {
  const { location } = useContext(RouterContext);
  const childArray = React.Children.toArray(children);

  let matchedElement = null;
  let matchedParams = {};
  let wildcardElement = null;

  for (const child of childArray) {
    if (!React.isValidElement(child)) continue;
    const pathProp = child.props.path;
    if (pathProp === '*') {
      if (!wildcardElement) wildcardElement = child.props.element;
      continue;
    }
    const params = matchPathPattern(pathProp, location.pathname);
    if (params !== null) {
      matchedElement = child.props.element;
      matchedParams = params;
      break;
    }
  }

  const finalElement = matchedElement || wildcardElement;
  return (
    <RouteParamsContext.Provider value={matchedParams}>
      {finalElement}
    </RouteParamsContext.Provider>
  );
}

export function Route() {
  return null;
}

export function Link({ to, onClick, children, ...rest }) {
  const { navigate } = useContext(RouterContext);

  const handleClick = (e) => {
    if (onClick) onClick(e);
    if (
      e.defaultPrevented ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      (rest.target && rest.target !== '_self')
    ) {
      return;
    }
    e.preventDefault();
    navigate(to);
  };

  return (
    <a href={to} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
}

export function useLocation() {
  return useContext(RouterContext).location;
}

export function useNavigate() {
  return useContext(RouterContext).navigate;
}

export function useParams() {
  return useContext(RouteParamsContext);
}

export function useSearchParams() {
  const { location, navigate } = useContext(RouterContext);
  const params = useMemo(() => new URLSearchParams(location.search), [location.search]);

  const setSearchParams = useCallback(
    (next) => {
      const sp = next instanceof URLSearchParams ? next : new URLSearchParams(next);
      const qs = sp.toString();
      navigate(qs ? `${location.pathname}?${qs}` : location.pathname, { replace: true });
    },
    [location.pathname, navigate]
  );

  return [params, setSearchParams];
}
