import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { IconButton } from './Controls';

export function Pages({ items, children, size = 24, more, loadMore }) {
    const [number, setNumber] = useState(0);
    const ref = useRef(null);
    const total = Math.ceil(items.length / size);
    const page = Math.max(0, Math.min(number, total - 1));
    function go(index) {
        if (index === total && more) loadMore();
        setNumber(index);
        ref.current?.closest('main')?.scrollTo(0, 0);
    }
    const controls = (total > 1 || more) && (
        <div className="pagination">
            <IconButton disabled={!page} label="Page précédente" onClick={() => go(page - 1)}>
                <ChevronLeft />
            </IconButton>
            <span>
                {page + 1} / {total}
                {more ? '+' : ''}
            </span>
            <IconButton
                disabled={page + 1 === total && !more}
                label="Page suivante"
                onClick={() => go(page + 1)}
            >
                <ChevronRight />
            </IconButton>
        </div>
    );
    return (
        <div ref={ref}>
            {controls}
            {children(items.slice(page * size, (page + 1) * size), page * size)}
            {controls}
        </div>
    );
}
