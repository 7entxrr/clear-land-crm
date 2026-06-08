export default function ReportLoading() {
  return (
    <div className="animate-pulse space-y-6 p-2">
      <div className="h-10 bg-gray-100 rounded-lg w-64" />
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="h-24 bg-gray-100 rounded-xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="h-72 bg-gray-100 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
