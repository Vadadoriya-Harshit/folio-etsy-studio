// Loading placeholders that copy the real layout, so nothing jumps when data arrives.
const Bar = ({ w = "100%", h = 12, r = 6 }) => <span className="sk" style={{ width: w, height: h, borderRadius: r }} />;

export function DashSkeleton() {
  return (
    <div className="skDash" aria-hidden="true" role="presentation">
      <div className="skKpis">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="skCard">
            <div className="skLine"><span className="sk" style={{ width: 42, height: 42, borderRadius: 12 }} /><Bar w="55%" /></div>
            <Bar w="45%" h={26} r={8} />
            <Bar w="60%" h={10} />
          </div>
        ))}
      </div>
      <div className="skTwo">
        <div className="skCard"><Bar w="30%" h={16} /><Bar w="45%" h={10} /><span className="sk skFill" /></div>
        <div className="skCard"><Bar w="45%" h={16} /><div className="skLine"><span className="sk" style={{ width: 96, height: 96, borderRadius: 99 }} /><div className="skStack"><Bar /><Bar w="85%" /><Bar w="70%" /></div></div></div>
      </div>
      <div className="skTwo skBottom">
        <div className="skCard">{[0, 1, 2].map((i) => <Bar key={i} h={46} r={12} />)}</div>
        <div className="skCard">{[0, 1, 2].map((i) => <div key={i} className="skLine"><span className="sk" style={{ width: 40, height: 40, borderRadius: 10 }} /><div className="skStack"><Bar w="60%" /><Bar w="35%" h={10} /></div></div>)}</div>
      </div>
    </div>
  );
}

export function RowsSkeleton({ rows = 4 }) {
  return (
    <div className="skRows" aria-hidden="true" role="presentation">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skLine">
          <span className="sk" style={{ width: 48, height: 48, borderRadius: 10 }} />
          <div className="skStack"><Bar w={i % 2 ? "50%" : "65%"} /><Bar w="30%" h={10} /></div>
        </div>
      ))}
    </div>
  );
}

export function CardsSkeleton({ count = 8, ratio = "1 / 1" }) {
  return (
    <div className="trGrid" aria-hidden="true" role="presentation">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skCard skTile">
          <span className="sk" style={{ aspectRatio: ratio, width: "100%", borderRadius: 12 }} />
          <Bar w="80%" /><Bar w="45%" h={10} />
        </div>
      ))}
    </div>
  );
}
