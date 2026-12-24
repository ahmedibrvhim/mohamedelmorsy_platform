import { user } from '../user.js';
import Icon from './Icon.jsx';

export default function Avatar() {
  return (
    <span className="avatar">
      {user.photo ? <img src={user.photo} alt="" /> : <Icon name="user" />}
    </span>
  );
}
