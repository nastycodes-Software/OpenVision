/* The WordPress screen around the interface: one frame, and its address kept in this page's address. */
(function () {
	const frame = document.getElementById('openvision-frame');
	const open = (hash) => { frame.contentWindow.location.hash = hash || '#/'; };

	// The appearance: the system's, until someone chooses.
	const dark = window.matchMedia('(prefers-color-scheme: dark)');
	const chosen = () => { try { return localStorage.getItem('openvision-theme'); } catch { return null; } };
	const paint = (theme) => {
		for (const page of [document, frame.contentDocument]) { page?.documentElement?.setAttribute('data-openvision-theme', theme); }
	};
	const follow = () => paint(chosen() ?? (dark.matches ? 'dark' : 'light'));
	dark.addEventListener('change', follow);
	window.addEventListener('storage', follow);
	follow();

	window.openvisionFrame = {
		toggleTheme() {
			const theme = document.documentElement.dataset.openvisionTheme === 'dark' ? 'light' : 'dark';
			try { localStorage.setItem('openvision-theme', theme); } catch { /* The choice lasts for this page. */ }
			paint(theme);
		},
		// Editors take the whole window, as the WordPress editor does.
		route(hash, focus) {
			history.replaceState(history.state, '', hash);
			mark(hash);
			document.body.classList.toggle('openvision-focus', focus);
		},
	};

	/** Marks the menu entry the open screen belongs to. The first one, Scenes, has no address of its own. */
	function mark(hash) {
		const links = [...document.querySelectorAll('#toplevel_page_openvision .wp-submenu a')];
		const best = links.find((link) => link.hash && hash.startsWith(link.hash)) ?? links[0];
		links.forEach((link) => {
			link.classList.toggle('current', link === best);
			link.parentElement.classList.toggle('current', link === best);
			if (link === best) { link.setAttribute('aria-current', 'page'); } else { link.removeAttribute('aria-current'); }
		});
	}

	document.getElementById('toplevel_page_openvision')?.addEventListener('click', (event) => {
		const link = event.target.closest('a');
		if (!link || event.ctrlKey || event.metaKey || event.shiftKey) { return; }
		event.preventDefault();
		open(link.hash);
	});
	window.addEventListener('hashchange', () => open(location.hash));
	frame.src = frame.dataset.src + (location.hash || '#/');
})();
