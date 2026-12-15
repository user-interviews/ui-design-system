import React, { useRef, useState } from 'react';

import mdx from './CheckboxButton.mdx';
import CheckboxButton, { CHECKED_STATES } from 'src/CheckboxButton';
import FormControlLabel from 'src/FormControlLabel';

export default {
  title: 'Components/CheckboxButton',
  component: CheckboxButton,
  parameters: {
    docs: {
      page: mdx,
    },
  },
};

export function Default() {
  const [isChecked, setIsChecked] = useState(CHECKED_STATES.CHECKED);

  const handleChange = () => {
    setIsChecked((prev) => !prev);
  };

  return (
    <CheckboxButton
      aria-label="Option 1"
      checked={isChecked}
      className="checkbox"
      disabled={false}
      id="1"
      type="checkbox"
      value={1}
      onChange={handleChange}
    />
  );
}

export function Indeterminate() {
  const inputEl = useRef(null);
  const [checked, setChecked] = useState([]);
  const checkboxes = ['1', '2', '3'];

  const onCheckAll = (event) => {
    if (event.target.checked) {
      setChecked(checkboxes);
    } else {
      setChecked([]);
    }
  };

  const onCheck = (event, value) => {
    if (event.target.checked) {
      setChecked([...checked, value]);
    } else {
      setChecked(checked.filter((item) => item !== value));
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', rowGap: '16px' }}>
      <CheckboxButton
        aria-label="Select all options"
        checked={checked.length === 3}
        id="select-all"
        indeterminate={checked.length > 0 && checked.length < 3}
        ref={inputEl}
        onChange={onCheckAll}
      />
      {checkboxes.map((item) => (
        <CheckboxButton
          aria-label={`Option ${item}`}
          checked={checked.includes(item)}
          id={item}
          key={item}
          value={item}
          onChange={(e) => onCheck(e, item)}
        />
      ))}
    </div>
  );
}

export function WithDescription() {
  const [checked, setChecked] = useState(false);
  const toggleChecked = () => {
    setChecked(!checked);
  };

  return (
    <FormControlLabel
      bordered
      checked={checked}
      Control={CheckboxButton}
      id="value-2"
      text="Label 2"
      value="2"
      onClick={toggleChecked}
    >
      This is where the description goes
    </FormControlLabel>
  );
}
