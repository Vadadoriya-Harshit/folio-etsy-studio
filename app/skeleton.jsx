// Loading placeholders that copy the real layout, so nothing jumps when data arrives.
const Bar = ({ w = "100%", h = 12, r = 6 }) => <span className="sk" style={{ width: w, height: h, borderRadius: r }} />;

export function DashSkeleton() {
  return (
    <div className="tw:grid tw:gap-3.5" aria-hidden="true" role="presentation">
      <div className="tw:grid tw:grid-cols-2 tw:gap-3.5 tw:md:grid-cols-3 tw:xl:grid-cols-6">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="tw:grid tw:content-start tw:gap-2.5 tw:rounded-2xl tw:border tw:border-(--line) tw:bg-(--paper) tw:p-4">
            <div className="tw:flex tw:items-center tw:gap-3"><span className="sk" style={{ width: 42, height: 42, borderRadius: 12 }} /><Bar w="55%" /></div>
            <Bar w="45%" h={26} r={8} />
            <Bar w="60%" h={10} />
          </div>
        ))}
      </div>
      <div className="tw:grid tw:gap-3.5 tw:lg:grid-cols-[1.9fr_1fr]">
        <div className="tw:grid tw:content-start tw:gap-2.5 tw:rounded-2xl tw:border tw:border-(--line) tw:bg-(--paper) tw:p-4"><Bar w="30%" h={16} /><Bar w="45%" h={10} /><span className="sk tw:block tw:h-30 tw:rounded-xl" /></div>
        <div className="tw:grid tw:content-start tw:gap-2.5 tw:rounded-2xl tw:border tw:border-(--line) tw:bg-(--paper) tw:p-4"><Bar w="45%" h={16} /><div className="tw:flex tw:items-center tw:gap-3"><span className="sk" style={{ width: 96, height: 96, borderRadius: 99 }} /><div className="tw:grid tw:min-w-0 tw:flex-1 tw:gap-2"><Bar /><Bar w="85%" /><Bar w="70%" /></div></div></div>
      </div>
      <div className="tw:grid tw:gap-3.5 tw:lg:grid-cols-[1.9fr_1fr]">
        <div className="tw:grid tw:content-start tw:gap-2.5 tw:rounded-2xl tw:border tw:border-(--line) tw:bg-(--paper) tw:p-4">{[0, 1, 2].map((i) => <Bar key={i} h={46} r={12} />)}</div>
        <div className="tw:grid tw:content-start tw:gap-2.5 tw:rounded-2xl tw:border tw:border-(--line) tw:bg-(--paper) tw:p-4">{[0, 1, 2].map((i) => <div key={i} className="tw:flex tw:items-center tw:gap-3"><span className="sk" style={{ width: 40, height: 40, borderRadius: 10 }} /><div className="tw:grid tw:min-w-0 tw:flex-1 tw:gap-2"><Bar w="60%" /><Bar w="35%" h={10} /></div></div>)}</div>
      </div>
    </div>
  );
}

export function RowsSkeleton({ rows = 4 }) {
  return (
    <div className="tw:grid tw:gap-2.5 tw:p-4" aria-hidden="true" role="presentation">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="tw:flex tw:items-center tw:gap-3">
          <span className="sk" style={{ width: 48, height: 48, borderRadius: 10 }} />
          <div className="tw:grid tw:min-w-0 tw:flex-1 tw:gap-2"><Bar w={i % 2 ? "50%" : "65%"} /><Bar w="30%" h={10} /></div>
        </div>
      ))}
    </div>
  );
}

export function CardsSkeleton({ count = 8, ratio = "1 / 1" }) {
  return (
    <div className="tw:grid tw:grid-cols-[repeat(auto-fill,minmax(190px,1fr))] tw:gap-3.5" aria-hidden="true" role="presentation">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="tw:grid tw:content-start tw:gap-2.5 tw:rounded-2xl tw:border tw:border-(--line) tw:bg-(--paper) tw:p-2.5">
          <span className="sk" style={{ aspectRatio: ratio, width: "100%", borderRadius: 12 }} />
          <Bar w="80%" /><Bar w="45%" h={10} />
        </div>
      ))}
    </div>
  );
}
