// Shown while a page's code is being downloaded (see lazyPage.js).
const PageLoading = () => (
  <div role="status" className="flex min-h-screen items-center justify-center bg-gradient-to-b from-[#4FC3FF] to-[#DDF4FF]">
    <div className="text-center">
      <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-white border-t-[#FF8A3D]" />
      <p className="mt-4 text-xl font-extrabold text-[#1E2A55]">Loading…</p>
    </div>
  </div>
);

export default PageLoading;
