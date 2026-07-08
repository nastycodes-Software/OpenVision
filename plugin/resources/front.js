/* Loads the script of the scenes once one comes into view. */
(function () {
	let script;
	const load = (src) => script ??= new Promise((resolve, reject) => {
		const tag = document.createElement('script');
		tag.src = src;
		tag.onload = resolve;
		tag.onerror = reject;
		document.head.append(tag);
	});
	const start = async (element) => {
		try {
			await load(element.dataset.src);
			// It keeps the picture that is there until the scene is ready.
			window.OpenVision.mount(element, JSON.parse(element.dataset.openvision));
		} catch (error) {
			console.error('OpenVision', error);
			const text = document.createElement('p');
			text.textContent = element.dataset.error;
			element.append(text);
		}
	};
	const visible = new IntersectionObserver((entries) => entries.forEach((entry) => {
		if (entry.isIntersecting) {
			visible.unobserve(entry.target);
			start(entry.target);
		}
	}), { rootMargin: '300px' });
	const scan = () => document.querySelectorAll('.openvision[data-openvision]:not([data-ready])').forEach((element) => {
		element.dataset.ready = '';
		visible.observe(element);
	});
	if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', scan); } else { scan(); }
})();
