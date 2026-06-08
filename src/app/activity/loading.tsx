export default function ActivityLoading() {
  return (
    <div className="animate-pulse space-y-6 p-2">
      <div className="h-10 bg-gray-100 rounded-lg w-72" />
      <div className="h-40 bg-gray-100 rounded-lg" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[...Array(8)].map((_, i) => (
          <div key={i} className="h-20 bg-gray-100 rounded-lg" />
        ))}
      </div>
    </div>
  );
}
