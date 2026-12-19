export default function Pagination({ page, hasMore, onPage, showPage = false }) {
  return (
    <div className={showPage ? 'actions pager' : 'actions'}>
      <button disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </button>
      {showPage && <span>Page {page}</span>}
      <button disabled={!hasMore} onClick={() => onPage(page + 1)}>
        Next
      </button>
    </div>
  );
}
